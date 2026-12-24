# -*- coding: utf-8 -*-
# «Para negocios» (/para-negocios, /en/for-business, /fr/commerces…): la página
# a la que llevan los QR del kit impreso, en los 8 idiomas de la web. La escribe
# build_pages.py (`pagina(l)`); aquí solo los textos y el HTML.
#
# Mismas reglas que el kit (docs/kit de la app) y que la decisión de Iván del
# 22-12-2026 sobre el precio: «Ahora, gratis» mientras Klendar arranca, sin
# tarjeta; más adelante será de pago, avisando con al menos 30 días; lo que
# costará, en persona. NUNCA una fecha, ni un precio, ni la cuota, ni el IVA, ni
# «30 días de prueba». Sin prometer clientes ni cifras; «sin comisión por
# canje» y «sin permanencia», sí. El coral, solo en el botón principal.
#
# Contacto (Iván, 22-12-2026): «no me importa dejar mi número para WhatsApp o
# que me llamen, y el correo también», pero «no quiero que aparezca mi nombre
# personal, que sea en nombre de Klendar»: el teléfono sin nombre, el correo
# general y todo en plural («nosotros»). El número va aquí escrito (antes se
# leía de «Datos de contacto para imprimir.txt», fuera del repo) porque los
# checks del pre-push importan build_pages.py y tienen que poder hacerlo en
# cualquier sitio; es el mismo que lleva la tarjeta del kit.
#
# Los enlaces se escriben con las direcciones españolas (/negocios,
# /para-entidades) y build_pages.py los lleva a las del idioma (`relocaliza`).
# /alta es la misma en todos (la cuenta elige el idioma sola y, con la app
# instalada, la abre); /panel lleva `?lang=` como en la cabecera. El dossier solo existe en español.
import re
import urllib.parse

TEL = '+34 672 92 45 87'
DIGITOS = re.sub(r'\D', '', TEL)
CORREO = 'info@klendar.app'
DOSSIER = '/assets/kit/klendar-dossier-negocios.pdf'
CSS = '<link rel="stylesheet" href="/assets/negocios.css?v=20261222d">'

IDIOMAS = ('es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it')

# Por idioma: pestaña y descripción (head), y el cuerpo. En `preguntas`,
# `{mail}` es el mailto con su asunto y su cuerpo. Las ideas por gremio, las
# mismas que las postales del kit (GREMIOS en docs/kit/kit.py de la app).
TEXTOS = {
  'es': dict(
    pestana='Para negocios · Klendar',
    desc='Publica ofertas y eventos en un minuto y que te encuentre quien está cerca. Ahora, gratis; sin comisión por canje y sin permanencia.',
    etiqueta='Klendar para negocios',
    h1='Clientes nuevos, eventos llenos y gente que vuelve.',
    lead='Publicas una oferta o un evento en un minuto y lo ve <strong>quien está cerca y busca qué hacer</strong>. Vienen, te enseñan su código y lo validas con tu móvil.',
    alta='Dar de alta mi negocio', llamar='Llamar',
    nota='<strong>Ahora, gratis</strong> mientras arrancamos · Sin comisión por canje · Sin permanencia',
    alt_portada='Una oferta en Klendar: «2x1 en pizza al corte» en Forno Nata, a 6 minutos andando, con su cuenta atrás, las plazas que quedan y el botón «Conseguir el código».',
    cifras=[('Ahora, gratis', 'Mientras arrancamos, y sin tarjeta. Te avisamos al menos 30 días antes de que sea de pago.'),
            ('0 € por canje', 'Nunca cobramos comisión. Lo que cobras es tuyo entero.'),
            ('Solo tu móvil', 'Sin datáfono, sin aparatos y sin tocar tu caja.')],
    como_h2='Así de fácil', como_sub='Desde la app o desde klendar.app/panel en el ordenador.',
    pasos=[('Publicas', 'Una oferta o un evento, con ideas para tu tipo de negocio. Tú pones el día, la hora y las plazas, y puede repetirse sola cada semana.',
            'La pantalla de nueva oferta: título, descripción, fotos, cuándo se puede canjear y el descuento.'),
           ('Lo ven cerca', 'En la app y en la web, quien busca qué hacer cerca. Quien te tiene en favoritos recibe un aviso.',
            'El mapa de Klendar con los sitios cercanos y lo que tienen ahora.'),
           ('Lo validas', 'Te enseñan su código QR, lo escaneas con la cámara y te pagan en tu caja, como siempre. Las plazas bajan solas.',
            '«¡Canje válido!»: la oferta, qué aplicar al cliente y su nombre.')],
    ideas_h2='Ideas para tu negocio',
    ideas_sub='Al publicar, el panel te propone las de tu tipo de negocio: tocas una, la ajustas y listo.',
    gremios=[
        ('Bares y restaurantes', '¿Cenamos hoy en tu local?', [
            ('Tapa gratis con la consumición', 'De martes a jueves, de 17:00 a 19:00. Se repite sola.'),
            ('El menú del día', 'Lo publicas cada mañana en un minuto.'),
            ('El partido lo pones tú', 'Quien busca dónde verlo encuentra tu local.')]),
        ('Cafeterías y panaderías', 'El desayuno de hoy, contigo.', [
            ('Café y tostada', 'De 10:00 a 12:00, a un precio especial entre semana.'),
            ('Al décimo café, uno gratis', 'Tu tarjeta de sellos, sin papel y en su móvil.'),
            ('Antes de cerrar', 'Lo que te queda hoy, publicado en dos toques.')]),
        ('Peluquería y estética', 'Hay alguien buscando hora.', [
            ('−20 % en corte esta tarde', 'Tú pones los huecos; cuando se llenan, se cierra.'),
            ('Bono de 5 sesiones', 'Lo cobras tú y el móvil lleva la cuenta.'),
            ('Regalo de cumpleaños', 'Un detalle ese día a quien te tiene en favoritos.')]),
        ('Gimnasios y estudios', 'La primera clase es la que engancha.', [
            ('Clase abierta', 'Sábado a las 10:00, 12 plazas con reserva.'),
            ('Solo primera visita', 'Una oferta para quien aún no te conoce.'),
            ('Bono de 10 clases', 'Sin tarjetas de cartón: cada uso, escaneado.')]),
        ('Tiendas', 'Que entren a ver lo nuevo.', [
            ('Ha llegado género', 'Una foto, y lo ve quien te tiene en favoritos.'),
            ('Segunda unidad a mitad', 'Hoy, este fin de semana o cuando tú digas.'),
            ('Un sello por compra', 'Y al completar la tarjeta, su premio.')]),
        ('Salas y cultura', 'Que nadie se entere tarde.', [
            ('Tu evento, con reserva', 'Reservan plaza y enseñan su código en la puerta.'),
            ('Lista de espera', 'Si alguien falla, la plaza pasa al siguiente.'),
            ('Tu ciclo, seguido', 'Quien lo sigue recibe aviso de cada fecha.')]),
    ],
    desliza='Desliza para ver más →',
    mas_h2='Y todo esto, incluido',
    mas=[('Favoritos y avisos', 'Quien te guarda se entera de lo nuevo, y puede apagar los avisos cuando quiera.'),
         ('Tarjetas de sellos', 'Sin papel: cada visita, un sello en su móvil.'),
         ('Reservas y lista de espera', 'Plazas, códigos en la puerta y el hueco pasa al siguiente.'),
         ('Tus cifras', 'Vistas, códigos y canjes de cada publicación.'),
         ('Tu equipo', 'Quien está en barra valida, sin tocar lo demás.'),
         ('En 8 idiomas', 'Lo que escribes le llega traducido a quien visita la zona.')],
    dossier='Todo lo que hace Klendar, función a función (PDF)',
    preg_h2='Lo que nos preguntan',
    preguntas=[
        ('¿Cuánto cuesta?',
         '<strong>Ahora, nada.</strong> Mientras Klendar arranca es gratis y no te pedimos tarjeta. Más adelante será de pago: '
         'te lo diremos con al menos 30 días de antelación y no se cobra nada hasta que elijas cómo pagar. Si entonces no te '
         'compensa, lo dejas: no hay permanencia. Lo que costará te lo contamos en persona, <a href="{mail}">sin compromiso</a>. '
         'Y nunca cobramos comisión por canje.'),
        ('¿Cuánto se tarda en empezar?',
         'El alta son unos 10 minutos y, si quieres, la hacemos juntos en tu local. La revisamos antes de hacerla '
         'pública, normalmente en 24–48 horas. Publicar una oferta, un minuto.'),
        ('¿Qué necesito?',
         'Un móvil con cámara (o un ordenador), el NIF o CIF, la dirección del local, el horario y un par de fotos. '
         'Sin datáfono, sin aparatos y sin tocar tu caja.'),
        ('¿Y si no viene nadie?',
         'No te vamos a prometer cifras: estamos empezando. Cuando publicas avisamos a quien te tiene en favoritos, '
         'y el cartel con QR de tu local trae a tu clientela de siempre.'),
        ('¿Quién sale antes en la app?',
         'Nadie puede pagar por salir antes. De serie, el orden es «Recomendado» (lo más nuevo, el tiempo de hoy y los '
         'gustos de cada persona) y cada uno puede cambiarlo. Lo que pagas no cuenta.'),
        ('¿Y si quiero dejarlo?',
         'Cuando quieras, sin penalización: puedes pausar el plan, cerrar unos días o eliminar el negocio desde el panel, '
         'y antes descargar tus datos.'),
        ('¿Qué no se puede anunciar?',
         'Tabaco, vapeo y apuestas. Las bebidas con alcohol, sí, cumpliendo la normativa. Lo legal, en las '
         '<a href="/negocios">condiciones para negocios</a>.'),
    ],
    fin_h2='¿Te lo enseñamos en cinco minutos?',
    fin_p='Nos pasamos por tu local o lo vemos por videollamada, y si te convence te lo dejamos montado.',
    pie='¿Ya tienes cuenta? <a href="/panel">Entra en tu panel</a>. ¿Eres un ayuntamiento, una asociación o una ONG? <a href="/para-entidades">Para vosotros es gratis</a>.',
    asunto='Quiero que me enseñéis Klendar',
    cuerpo='Hola:\n\nMe gustaría que me enseñaseis Klendar.\n\nNegocio: \nCiudad: \nTeléfono: \nMejor hora para llamar: \n',
    wa='Hola. Tengo un negocio y me gustaría ver cómo funciona Klendar.',
  ),
  'en': dict(
    pestana='For businesses · Klendar',
    desc='Post offers and events in a minute and get found by people nearby. Free for now, with no commission per redemption and no lock-in.',
    etiqueta='Klendar for businesses',
    h1='New customers, full events and people who come back.',
    lead='You post an offer or an event in a minute and it’s seen by <strong>people nearby looking for something to do</strong>. They come in, show you their code and you validate it with your phone.',
    alta='Register my business', llamar='Call',
    nota='<strong>Free for now</strong> while we get started · No commission per redemption · No lock-in',
    alt_portada='An offer on Klendar: “2-for-1 pizza by the slice” at Forno Nata, a 6-minute walk away, with its countdown, the places left and the “Get the code” button.',
    cifras=[('Free for now', 'While we get started, and no card needed. We’ll tell you at least 30 days before it becomes paid.'),
            ('€0 per redemption', 'We never charge commission. What you take is all yours.'),
            ('Just your phone', 'No card terminal, no devices and no changes to your till.')],
    como_h2='It’s this easy', como_sub='From the app, or from klendar.app/panel on a computer.',
    pasos=[('You post', 'An offer or an event, with ideas for your kind of business. You set the day, the time and the places, and it can repeat itself every week.',
            'The new offer screen: title, description, photos, when it can be redeemed and the discount.'),
           ('People nearby see it', 'In the app and on the web, people nearby looking for something to do. Anyone who has you in their favourites gets an alert.',
            'The Klendar map with places nearby and what they have on right now.'),
           ('You validate it', 'They show you their QR code, you scan it with the camera and they pay at your till, as always. The places count down by themselves.',
            '“Valid redemption!”: the offer, what to apply for the customer and their name.')],
    ideas_h2='Ideas for your business',
    ideas_sub='When you post, the dashboard suggests the ones for your kind of business: tap one, adjust it and you’re done.',
    gremios=[
        ('Bars and restaurants', 'Dinner at yours tonight?', [
            ('Free tapa with a drink', 'Tuesday to Thursday, 17:00 to 19:00. It repeats by itself.'),
            ('Today’s set menu', 'Post it every morning in a minute.'),
            ('You’re showing the match', 'People looking for somewhere to watch it find your place.')]),
        ('Cafés and bakeries', 'Today’s breakfast, at yours.', [
            ('Coffee and toast', '10:00 to 12:00, at a special price on weekdays.'),
            ('Tenth coffee free', 'Your stamp card, paperless and on their phone.'),
            ('Before closing', 'What’s left today, posted in two taps.')]),
        ('Hair and beauty', 'Someone’s looking for an appointment.', [
            ('−20% on a cut this afternoon', 'You set the slots; when they’re full, it closes.'),
            ('5-session pass', 'You take the payment and the phone keeps count.'),
            ('Birthday treat', 'A little something on the day for anyone who has you in their favourites.')]),
        ('Gyms and studios', 'The first class is the one that hooks them.', [
            ('Open class', 'Saturday at 10:00, 12 places with booking.'),
            ('First visit only', 'An offer for people who don’t know you yet.'),
            ('10-class pass', 'No cardboard cards: every use, scanned.')]),
        ('Shops', 'Get them in to see what’s new.', [
            ('New stock is in', 'One photo, and anyone who has you in their favourites sees it.'),
            ('Second item half price', 'Today, this weekend or whenever you say.'),
            ('A stamp per purchase', 'And when the card is full, their reward.')]),
        ('Venues and culture', 'So nobody finds out too late.', [
            ('Your event, with booking', 'They book a place and show their code at the door.'),
            ('Waiting list', 'If someone drops out, the place goes to the next person.'),
            ('Your series, followed', 'Followers get an alert for every date.')]),
    ],
    desliza='Swipe to see more →',
    mas_h2='And all this, included',
    mas=[('Favourites and alerts', 'Anyone who saves you hears about what’s new, and can turn alerts off at any time.'),
         ('Stamp cards', 'Paperless: every visit, a stamp on their phone.'),
         ('Bookings and waiting list', 'Places, codes at the door, and a free spot goes to the next person.'),
         ('Your numbers', 'Views, codes and redemptions for each post.'),
         ('Your team', 'Whoever’s behind the bar validates, without touching anything else.'),
         ('In 8 languages', 'What you write reaches visitors to the area translated.')],
    dossier='Everything Klendar does, feature by feature (PDF, in Spanish)',
    preg_h2='What people ask us',
    preguntas=[
        ('How much does it cost?',
         '<strong>Right now, nothing.</strong> While Klendar is getting started it’s free and we don’t ask for a card. Later on it will be paid: '
         'we’ll tell you at least 30 days in advance and nothing is charged until you choose how to pay. If it isn’t worth it for you then, '
         'you leave: there’s no lock-in. We’ll tell you what it will cost in person, <a href="{mail}">with no obligation</a>. '
         'And we never charge commission per redemption.'),
        ('How long does it take to get started?',
         'Signing up takes about 10 minutes and, if you like, we’ll do it together at your place. We review it before it goes public, '
         'usually within 24–48 hours. Posting an offer: one minute.'),
        ('What do I need?',
         'A phone with a camera (or a computer), your Spanish tax number (NIF or CIF), the venue’s address, your opening hours and a couple of photos. '
         'No card terminal, no devices and no changes to your till.'),
        ('What if nobody comes?',
         'We won’t promise you numbers: we’re just starting. When you post, we alert people who have you in their favourites, '
         'and the QR poster in your venue brings in your regulars.'),
        ('Who appears first in the app?',
         'Nobody can pay to appear first. By default the order is “Recommended” (what’s newest, today’s weather and each person’s '
         'interests) and anyone can change it. What you pay doesn’t count.'),
        ('What if I want to stop?',
         'Whenever you like, with no penalty: you can pause your plan, close for a few days or delete the business from the dashboard, '
         'and download your data first.'),
        ('What can’t be advertised?',
         'Tobacco, vaping and gambling. Alcoholic drinks, yes, within the rules. The legal side is in the '
         '<a href="/negocios">business terms</a>.'),
    ],
    fin_h2='Shall we show you in five minutes?',
    fin_p='We’ll drop by your place or show you on a video call, and if you like it we’ll leave it all set up for you.',
    pie='Already have an account? <a href="/panel">Go to your dashboard</a>. Are you a council, an association or an NGO? <a href="/para-entidades">For you it’s free</a>.',
    asunto='I’d like you to show me Klendar',
    cuerpo='Hello,\n\nI’d like you to show me Klendar.\n\nBusiness: \nCity: \nPhone: \nBest time to call: \n',
    wa='Hello. I have a business and I’d like to see how Klendar works.',
  ),
  'ca': dict(
    pestana='Per a negocis · Klendar',
    desc='Publica ofertes i esdeveniments en un minut i que et trobi qui és a prop. Ara, gratis; sense comissió per bescanvi i sense permanència.',
    etiqueta='Klendar per a negocis',
    h1='Clients nous, esdeveniments plens i gent que torna.',
    lead='Publiques una oferta o un esdeveniment en un minut i ho veu <strong>qui és a prop i busca què fer</strong>. Vénen, t’ensenyen el seu codi i el valides amb el mòbil.',
    alta='Donar d’alta el meu negoci', llamar='Trucar',
    nota='<strong>Ara, gratis</strong> mentre arrenquem · Sense comissió per bescanvi · Sense permanència',
    alt_portada='Una oferta a Klendar: «2x1 en pizza al tall» a Forno Nata, a 6 minuts a peu, amb el compte enrere, les places que queden i el botó «Aconsegueix el codi».',
    cifras=[('Ara, gratis', 'Mentre arrenquem, i sense targeta. T’avisem com a mínim 30 dies abans que sigui de pagament.'),
            ('0 € per bescanvi', 'Mai no cobrem comissió. El que cobres és tot teu.'),
            ('Només el teu mòbil', 'Sense datàfon, sense aparells i sense tocar la teva caixa.')],
    como_h2='Així de fàcil', como_sub='Des de l’app o des de klendar.app/panel a l’ordinador.',
    pasos=[('Publiques', 'Una oferta o un esdeveniment, amb idees per al teu tipus de negoci. Tu poses el dia, l’hora i les places, i es pot repetir sola cada setmana.',
            'La pantalla de nova oferta: títol, descripció, fotos, quan es pot bescanviar i el descompte.'),
           ('Ho veuen a prop', 'A l’app i al web, qui busca què fer a prop. Qui et té als preferits rep un avís.',
            'El mapa de Klendar amb els llocs propers i el que tenen ara.'),
           ('Ho valides', 'T’ensenyen el seu codi QR, l’escaneges amb la càmera i et paguen a la teva caixa, com sempre. Les places baixen soles.',
            '«Bescanvi vàlid!»: l’oferta, què cal aplicar al client i el seu nom.')],
    ideas_h2='Idees per al teu negoci',
    ideas_sub='Quan publiques, el tauler et proposa les del teu tipus de negoci: en toques una, l’ajustes i llestos.',
    gremios=[
        ('Bars i restaurants', 'Sopem avui al teu local?', [
            ('Tapa gratis amb la consumició', 'De dimarts a dijous, de 17:00 a 19:00. Es repeteix sola.'),
            ('El menú del dia', 'El publiques cada matí en un minut.'),
            ('El partit el poses tu', 'Qui busca on veure’l troba el teu local.')]),
        ('Cafeteries i forns', 'L’esmorzar d’avui, amb tu.', [
            ('Cafè i torrada', 'De 10:00 a 12:00, a un preu especial entre setmana.'),
            ('Al desè cafè, un de gratis', 'La teva targeta de segells, sense paper i al seu mòbil.'),
            ('Abans de tancar', 'El que et queda avui, publicat en dos tocs.')]),
        ('Perruqueria i estètica', 'Hi ha algú buscant hora.', [
            ('−20 % en tall aquesta tarda', 'Tu poses els forats; quan s’omplen, es tanca.'),
            ('Bo de 5 sessions', 'El cobres tu i el mòbil porta el compte.'),
            ('Regal d’aniversari', 'Un detall aquell dia per a qui et té als preferits.')]),
        ('Gimnasos i estudis', 'La primera classe és la que enganxa.', [
            ('Classe oberta', 'Dissabte a les 10:00, 12 places amb reserva.'),
            ('Només primera visita', 'Una oferta per a qui encara no et coneix.'),
            ('Bo de 10 classes', 'Sense targetes de cartró: cada ús, escanejat.')]),
        ('Botigues', 'Que entrin a veure el que és nou.', [
            ('Ha arribat gènere', 'Una foto, i ho veu qui et té als preferits.'),
            ('Segona unitat a meitat de preu', 'Avui, aquest cap de setmana o quan tu diguis.'),
            ('Un segell per compra', 'I en completar la targeta, el seu premi.')]),
        ('Sales i cultura', 'Que ningú no se n’assabenti tard.', [
            ('El teu esdeveniment, amb reserva', 'Reserven plaça i ensenyen el codi a la porta.'),
            ('Llista d’espera', 'Si algú falla, la plaça passa al següent.'),
            ('El teu cicle, seguit', 'Qui el segueix rep un avís de cada data.')]),
    ],
    desliza='Llisca per veure’n més →',
    mas_h2='I tot això, inclòs',
    mas=[('Preferits i avisos', 'Qui et desa s’assabenta del que és nou, i pot apagar els avisos quan vulgui.'),
         ('Targetes de segells', 'Sense paper: cada visita, un segell al seu mòbil.'),
         ('Reserves i llista d’espera', 'Places, codis a la porta i el forat passa al següent.'),
         ('Les teves xifres', 'Visualitzacions, codis i bescanvis de cada publicació.'),
         ('El teu equip', 'Qui és a la barra valida, sense tocar la resta.'),
         ('En 8 idiomes', 'El que escrius li arriba traduït a qui visita la zona.')],
    dossier='Tot el que fa Klendar, funció per funció (PDF, en castellà)',
    preg_h2='El que ens pregunten',
    preguntas=[
        ('Quant costa?',
         '<strong>Ara, res.</strong> Mentre Klendar arrenca és gratis i no et demanem targeta. Més endavant serà de pagament: '
         't’ho direm amb almenys 30 dies d’antelació i no es cobra res fins que triïs com pagar. Si llavors no et compensa, '
         'ho deixes: no hi ha permanència. El que costarà t’ho expliquem en persona, <a href="{mail}">sense compromís</a>. '
         'I mai no cobrem comissió per bescanvi.'),
        ('Quant es triga a començar?',
         'L’alta són uns 10 minuts i, si vols, la fem junts al teu local. La revisem abans de fer-la pública, '
         'normalment en 24–48 hores. Publicar una oferta, un minut.'),
        ('Què necessito?',
         'Un mòbil amb càmera (o un ordinador), el NIF o CIF, l’adreça del local, l’horari i un parell de fotos. '
         'Sense datàfon, sense aparells i sense tocar la teva caixa.'),
        ('I si no ve ningú?',
         'No et prometrem xifres: estem començant. Quan publiques avisem qui et té als preferits, '
         'i el cartell amb QR del teu local porta la teva clientela de sempre.'),
        ('Qui surt abans a l’app?',
         'Ningú no pot pagar per sortir abans. Per defecte, l’ordre és «Recomanat» (el més nou, el temps d’avui i els gustos '
         'de cada persona) i cadascú el pot canviar. El que pagues no hi compta.'),
        ('I si ho vull deixar?',
         'Quan vulguis, sense penalització: pots pausar el pla, tancar uns dies o eliminar el negoci des del tauler, '
         'i abans descarregar les teves dades.'),
        ('Què no es pot anunciar?',
         'Tabac, vapeig i apostes. Les begudes amb alcohol, sí, complint la normativa. La part legal, a les '
         '<a href="/negocios">condicions per a negocis</a>.'),
    ],
    fin_h2='T’ho ensenyem en cinc minuts?',
    fin_p='Passem pel teu local o ho mirem per videotrucada, i si et convenç t’ho deixem muntat.',
    pie='Ja tens compte? <a href="/panel">Entra al teu tauler</a>. Ets un ajuntament, una associació o una ONG? <a href="/para-entidades">Per a vosaltres és gratis</a>.',
    asunto='Vull que m’ensenyeu Klendar',
    cuerpo='Hola:\n\nM’agradaria que m’ensenyéssiu Klendar.\n\nNegoci: \nCiutat: \nTelèfon: \nMillor hora per trucar: \n',
    wa='Hola. Tinc un negoci i m’agradaria veure com funciona Klendar.',
  ),
  'gl': dict(
    pestana='Para negocios · Klendar',
    desc='Publica ofertas e eventos nun minuto e que te atope quen está preto. Agora, de balde; sen comisión por canxe e sen permanencia.',
    etiqueta='Klendar para negocios',
    h1='Clientes novos, eventos cheos e xente que volve.',
    lead='Publicas unha oferta ou un evento nun minuto e veo <strong>quen está preto e busca que facer</strong>. Veñen, amósanche o seu código e valídalo co teu móbil.',
    alta='Dar de alta o meu negocio', llamar='Chamar',
    nota='<strong>Agora, de balde</strong> mentres arrincamos · Sen comisión por canxe · Sen permanencia',
    alt_portada='Unha oferta en Klendar: «2x1 en pizza ao corte» en Forno Nata, a 6 minutos a pé, coa súa conta atrás, as prazas que quedan e o botón «Conseguir o código».',
    cifras=[('Agora, de balde', 'Mentres arrincamos, e sen tarxeta. Avisámoste polo menos 30 días antes de que sexa de pago.'),
            ('0 € por canxe', 'Nunca cobramos comisión. O que cobras é todo teu.'),
            ('Só o teu móbil', 'Sen datáfono, sen aparellos e sen tocar a túa caixa.')],
    como_h2='Así de doado', como_sub='Desde a app ou desde klendar.app/panel no ordenador.',
    pasos=[('Ti publicas', 'Unha oferta ou un evento, con ideas para o teu tipo de negocio. Ti pos o día, a hora e as prazas, e pode repetirse soa cada semana.',
            'A pantalla de nova oferta: título, descrición, fotos, cando se pode canxear e o desconto.'),
           ('Veno preto', 'Na app e na web, quen busca que facer preto. Quen te ten en favoritos recibe un aviso.',
            'O mapa de Klendar cos sitios próximos e o que teñen agora.'),
           ('Ti valídalo', 'Amósanche o seu código QR, escanéalo coa cámara e págante na túa caixa, coma sempre. As prazas baixan soas.',
            '«Canxe válido!»: a oferta, que aplicarlle ao cliente e o seu nome.')],
    ideas_h2='Ideas para o teu negocio',
    ideas_sub='Ao publicar, o panel proponche as do teu tipo de negocio: tocas unha, axústala e listo.',
    gremios=[
        ('Bares e restaurantes', 'Ceamos hoxe no teu local?', [
            ('Tapa de balde coa consumición', 'De martes a xoves, das 17:00 ás 19:00. Repítese soa.'),
            ('O menú do día', 'Publícalo cada mañá nun minuto.'),
            ('O partido pos ti', 'Quen busca onde velo atopa o teu local.')]),
        ('Cafetarías e panadarías', 'O almorzo de hoxe, contigo.', [
            ('Café e torrada', 'Das 10:00 ás 12:00, a un prezo especial entre semana.'),
            ('Ao décimo café, un de balde', 'A túa tarxeta de selos, sen papel e no seu móbil.'),
            ('Antes de pechar', 'O que che queda hoxe, publicado en dous toques.')]),
        ('Perruquería e estética', 'Hai alguén buscando hora.', [
            ('−20 % no corte esta tarde', 'Ti pos os ocos; cando se enchen, péchase.'),
            ('Bono de 5 sesións', 'Cóbralo ti e o móbil leva a conta.'),
            ('Agasallo de aniversario', 'Un detalle ese día para quen te ten en favoritos.')]),
        ('Ximnasios e estudos', 'A primeira clase é a que engancha.', [
            ('Clase aberta', 'O sábado ás 10:00, 12 prazas con reserva.'),
            ('Só primeira visita', 'Unha oferta para quen aínda non te coñece.'),
            ('Bono para 10 clases', 'Sen tarxetas de cartón: cada uso, escaneado.')]),
        ('Tendas', 'Que entren ver o novo.', [
            ('Chegou xénero', 'Unha foto, e veo quen te ten en favoritos.'),
            ('Segunda unidade á metade', 'Hoxe, esta fin de semana ou cando ti digas.'),
            ('Un selo por compra', 'E ao completar a tarxeta, o seu premio.')]),
        ('Salas e cultura', 'Que ninguén se entere tarde.', [
            ('O teu evento, con reserva', 'Reservan praza e amosan o seu código na porta.'),
            ('Con lista de espera', 'Se alguén falla, a praza pasa ao seguinte.'),
            ('O teu ciclo, seguido', 'Quen o segue recibe aviso de cada data.')]),
    ],
    desliza='Esvara para ver máis →',
    mas_h2='E todo isto, incluído',
    mas=[('Favoritos e avisos', 'Quen te garda entérase do novo, e pode apagar os avisos cando queira.'),
         ('Tarxetas de selos', 'Sen papel: cada visita, un selo no seu móbil.'),
         ('Reservas e lista de espera', 'Prazas, códigos na porta e o oco pasa ao seguinte.'),
         ('As túas cifras', 'Vistas, códigos e canxes de cada publicación.'),
         ('O teu equipo', 'Quen está na barra valida, sen tocar o demais.'),
         ('En 8 linguas', 'O que escribes chégalle traducido a quen visita a zona.')],
    dossier='Todo o que fai Klendar, función a función (PDF, en castelán)',
    preg_h2='O que nos preguntan',
    preguntas=[
        ('Canto custa?',
         '<strong>Agora, nada.</strong> Mentres Klendar arrinca é de balde e non che pedimos tarxeta. Máis adiante será de pago: '
         'dirémoscho con polo menos 30 días de antelación e non se cobra nada ata que escollas como pagar. Se entón non che '
         'compensa, déixalo: non hai permanencia. O que custará contámoscho en persoa, <a href="{mail}">sen compromiso</a>. '
         'E nunca cobramos comisión por canxe.'),
        ('Canto se tarda en comezar?',
         'A alta son uns 10 minutos e, se queres, facémola xuntos no teu local. Revisámola antes de facela pública, '
         'normalmente en 24–48 horas. Publicar unha oferta, un minuto.'),
        ('Que necesito?',
         'Un móbil con cámara (ou un ordenador), o NIF ou CIF, o enderezo do local, o horario e un par de fotos. '
         'Sen datáfono, sen aparellos e sen tocar a túa caixa.'),
        ('E se non vén ninguén?',
         'Non che imos prometer cifras: estamos a comezar. Cando publicas avisamos a quen te ten en favoritos, '
         'e o cartel con QR do teu local trae a túa clientela de sempre.'),
        ('Quen sae antes na app?',
         'Ninguén pode pagar por saír antes. Por defecto, a orde é «Recomendado» (o máis novo, o tempo de hoxe e os gustos '
         'de cada persoa) e cada un pode cambiala. O que pagas non conta.'),
        ('E se quero deixalo?',
         'Cando queiras, sen penalización: podes pausar o plan, pechar uns días ou eliminar o negocio desde o panel, '
         'e antes descargar os teus datos.'),
        ('Que non se pode anunciar?',
         'Tabaco, vapeo e apostas. As bebidas con alcohol, si, cumprindo a normativa. O legal, nas '
         '<a href="/negocios">condicións para negocios</a>.'),
    ],
    fin_h2='Ensinámoscho en cinco minutos?',
    fin_p='Pasamos polo teu local ou mirámolo por videochamada, e se te convence deixámoscho montado.',
    pie='Xa tes conta? <a href="/panel">Entra no teu panel</a>. Es un concello, unha asociación ou unha ONG? <a href="/para-entidades">Para vós é de balde</a>.',
    asunto='Quero que me ensinedes Klendar',
    cuerpo='Ola:\n\nGustaríame que me ensinásedes Klendar.\n\nNegocio: \nCidade: \nTeléfono: \nMellor hora para chamar: \n',
    wa='Ola. Teño un negocio e gustaríame ver como funciona Klendar.',
  ),
  'eu': dict(
    pestana='Negozioentzat · Klendar',
    desc='Argitaratu eskaintzak eta ekitaldiak minutu batean, eta aurki zaitzala inguruan dagoenak. Orain, doan; trukeko komisiorik eta iraupen-konpromisorik gabe.',
    etiqueta='Klendar negozioentzat',
    h1='Bezero berriak, ekitaldi beteak eta itzultzen den jendea.',
    lead='Eskaintza edo ekitaldi bat minutu batean argitaratzen duzu, eta <strong>inguruan zer egin bilatzen ari denak</strong> ikusten du. Etortzen dira, beren kodea erakusten dizute eta zure mugikorrarekin baliozkotzen duzu.',
    alta='Eman alta nire negozioari', llamar='Deitu',
    nota='<strong>Orain, doan</strong> abian jartzen ari garen bitartean · Trukeko komisiorik gabe · Iraupen-konpromisorik gabe',
    alt_portada='Eskaintza bat Klendarren: «2x1 pizza zatitan» Forno Natan, oinez 6 minutura, atzerako kontaketarekin, geratzen diren plazekin eta «Lortu kodea» botoiarekin.',
    cifras=[('Orain, doan', 'Abian jartzen ari garen bitartean, eta txartelik gabe. Ordainpekoa izan baino gutxienez 30 egun lehenago abisatuko dizugu.'),
            ('0 € trukeko', 'Ez dugu inoiz komisiorik kobratzen. Kobratzen duzuna osorik da zurea.'),
            ('Zure mugikorra soilik', 'Datafonorik gabe, gailurik gabe eta zure kutxa ukitu gabe.')],
    como_h2='Hain erraza', como_sub='Aplikaziotik edo ordenagailuan klendar.app/panel helbidetik.',
    pasos=[('Argitaratzen duzu', 'Eskaintza edo ekitaldi bat, zure negozio motarako ideiekin. Zuk jartzen dituzu eguna, ordua eta plazak, eta astero errepika daiteke bere kabuz.',
            'Eskaintza berriaren pantaila: izenburua, deskribapena, argazkiak, noiz truka daitekeen eta deskontua.'),
           ('Inguruan ikusten dute', 'Aplikazioan eta webgunean, inguruan zer egin bilatzen ari denak. Gogokoetan zaituenak abisu bat jasotzen du.',
            'Klendarren mapa, inguruko lekuekin eta orain dutenarekin.'),
           ('Baliozkotzen duzu', 'Beren QR kodea erakusten dizute, kamerarekin eskaneatzen duzu eta zure kutxan ordaintzen dizute, betiko moduan. Plazak berez jaisten dira.',
            '«Truke baliozkoa!»: eskaintza, bezeroari zer aplikatu eta haren izena.')],
    ideas_h2='Ideiak zure negoziorako',
    ideas_sub='Argitaratzean, panelak zure negozio motakoak proposatzen dizkizu: bat ukitu, doitu eta kito.',
    gremios=[
        ('Tabernak eta jatetxeak', 'Gaur zure lokalean afalduko dugu?', [
            ('Pintxoa doan edariarekin', 'Asteartetik ostegunera, 17:00etatik 19:00etara. Bere kabuz errepikatzen da.'),
            ('Eguneko menua', 'Goizero argitaratzen duzu minutu batean.'),
            ('Partida zuk jartzen duzu', 'Non ikusi bilatzen ari denak zure lokala aurkitzen du.')]),
        ('Kafetegiak eta okindegiak', 'Gaurko gosaria, zurekin.', [
            ('Kafea eta txigorkia', '10:00etatik 12:00etara, prezio berezian astegunetan.'),
            ('Hamargarren kafea, doan', 'Zure zigilu-txartela, paperik gabe eta haren mugikorrean.'),
            ('Itxi aurretik', 'Gaur geratzen zaizuna, bi ukitutan argitaratuta.')]),
        ('Ile-apaindegia eta estetika', 'Norbait ordu bila dabil.', [
            ('−20 % ile-mozketan gaur arratsaldean', 'Zuk jartzen dituzu hutsuneak; betetzen direnean, ixten da.'),
            ('5 saioko bonua', 'Zuk kobratzen duzu eta mugikorrak eramaten du kontua.'),
            ('Urtebetetze-oparia', 'Xehetasun bat egun horretan gogokoetan zaituenarentzat.')]),
        ('Gimnasioak eta estudioak', 'Lehen klasea da harrapatzen duena.', [
            ('Klase irekia', 'Larunbatean 10:00etan, 12 plaza erreserbarekin.'),
            ('Lehen bisitarako soilik', 'Oraindik ezagutzen ez zaituenarentzako eskaintza.'),
            ('10 klaseko bonua', 'Kartoizko txartelik gabe: erabilera bakoitza, eskaneatuta.')]),
        ('Dendak', 'Sar daitezela berria ikustera.', [
            ('Salgai berria iritsi da', 'Argazki bat, eta gogokoetan zaituenak ikusten du.'),
            ('Bigarren unitatea erdi prezioan', 'Gaur, asteburu honetan edo zuk esaten duzunean.'),
            ('Zigilu bat erosketa bakoitzeko', 'Eta txartela betetzean, bere saria.')]),
        ('Aretoak eta kultura', 'Inor ez dadila berandu enteratu.', [
            ('Zure ekitaldia, erreserbarekin', 'Plaza erreserbatzen dute eta kodea atean erakusten dute.'),
            ('Itxaron-zerrenda', 'Norbaitek huts egiten badu, plaza hurrengoari pasatzen zaio.'),
            ('Zure zikloa, jarraituta', 'Jarraitzen duenak data bakoitzaren abisua jasotzen du.')]),
    ],
    desliza='Irristatu gehiago ikusteko →',
    mas_h2='Eta hau guztia, barne',
    mas=[('Gogokoak eta abisuak', 'Gordetzen zaituenak jakiten du zer dagoen berri, eta nahi duenean itzal ditzake abisuak.'),
         ('Zigilu-txartelak', 'Paperik gabe: bisita bakoitzean, zigilu bat haren mugikorrean.'),
         ('Erreserbak eta itxaron-zerrenda', 'Plazak, kodeak atean eta hutsunea hurrengoari pasatzen zaio.'),
         ('Zure zifrak', 'Argitalpen bakoitzaren ikustaldiak, kodeak eta trukeak.'),
         ('Zure taldea', 'Barran dagoenak baliozkotzen du, gainerakoa ukitu gabe.'),
         ('8 hizkuntzatan', 'Idazten duzuna itzulita iristen zaio eremua bisitatzen duenari.')],
    dossier='Klendarrek egiten duen guztia, funtzioz funtzio (PDF, gaztelaniaz)',
    preg_h2='Galdetzen digutena',
    preguntas=[
        ('Zenbat balio du?',
         '<strong>Orain, ezer ez.</strong> Klendar abian jartzen ari den bitartean doan da, eta ez dizugu txartelik eskatzen. '
         'Aurrerago ordainpekoa izango da: gutxienez 30 egun lehenago esango dizugu, eta ez da ezer kobratzen nola ordaindu '
         'aukeratu arte. Orduan merezi ez badizu, utzi egiten duzu: ez dago iraupen-konpromisorik. Zenbat balioko duen aurrez '
         'aurre azalduko dizugu, <a href="{mail}">konpromisorik gabe</a>. Eta ez dugu inoiz trukeko komisiorik kobratzen.'),
        ('Zenbat denbora behar da hasteko?',
         'Alta ematea 10 minutu ingurukoa da eta, nahi baduzu, elkarrekin egingo dugu zure lokalean. Publiko egin aurretik '
         'berrikusten dugu, normalean 24–48 ordutan. Eskaintza bat argitaratzea, minutu bat.'),
        ('Zer behar dut?',
         'Kameradun mugikor bat (edo ordenagailu bat), IFZ edo IFK, lokalaren helbidea, ordutegia eta argazki pare bat. '
         'Datafonorik gabe, gailurik gabe eta zure kutxa ukitu gabe.'),
        ('Eta inor etortzen ez bada?',
         'Ez dizugu zifrarik aginduko: hasten ari gara. Argitaratzen duzunean gogokoetan zaituztenei abisatzen diegu, '
         'eta zure lokaleko QR kartelak betiko bezeroak ekartzen ditu.'),
        ('Nor ateratzen da lehenago aplikazioan?',
         'Inork ezin du ordaindu lehenago ateratzeko. Berez, ordena «Gomendatua» da (berrienak, gaurko eguraldia eta '
         'pertsona bakoitzaren gustuak), eta bakoitzak alda dezake. Ordaintzen duzunak ez du kontatzen.'),
        ('Eta utzi nahi badut?',
         'Nahi duzunean, zigorrik gabe: plana pausatu, egun batzuk itxi edo negozioa ezabatu dezakezu paneletik, '
         'eta aurretik zure datuak deskargatu.'),
        ('Zer ezin da iragarri?',
         'Tabakoa, zigarro elektronikoak eta apustuak. Edari alkoholdunak bai, araudia betez. Lege-alderdia, hemen: '
         '<a href="/negocios">negozioentzako baldintzak</a>.'),
    ],
    fin_h2='Bost minututan erakutsiko dizugu?',
    fin_p='Zure lokaletik pasatuko gara edo bideodei bidez ikusiko dugu, eta konbentzitzen bazaitu, prest utziko dizugu.',
    pie='Kontua baduzu jada? <a href="/panel">Sartu zure panelera</a>. Udala, elkartea edo GKE bat zara? <a href="/para-entidades">Zuentzat doan da</a>.',
    asunto='Klendar erakustea nahi nuke',
    cuerpo='Kaixo:\n\nKlendar erakustea gustatuko litzaidake.\n\nNegozioa: \nHiria: \nTelefonoa: \nDeitzeko ordu onena: \n',
    wa='Kaixo. Negozio bat daukat eta Klendar nola dabilen ikusi nahiko nuke.',
  ),
  'fr': dict(
    pestana='Pour les commerces · Klendar',
    desc='Publie des offres et des événements en une minute et fais-toi trouver par les gens du coin. Gratuit pour l’instant, sans commission par utilisation et sans engagement.',
    etiqueta='Klendar pour les commerces',
    h1='De nouveaux clients, des événements complets et des gens qui reviennent.',
    lead='Tu publies une offre ou un événement en une minute et <strong>ceux qui sont à côté et cherchent quoi faire</strong> le voient. Ils viennent, te montrent leur code et tu le valides avec ton téléphone.',
    alta='Inscrire mon commerce', llamar='Appeler',
    nota='<strong>Gratuit pour l’instant</strong>, le temps du lancement · Sans commission par utilisation · Sans engagement',
    alt_portada='Une offre dans Klendar : « 2 pour 1 sur la pizza à la part » chez Forno Nata, à 6 minutes à pied, avec son compte à rebours, les places restantes et le bouton « Obtenir le code ».',
    cifras=[('Gratuit pour l’instant', 'Le temps du lancement, et sans carte bancaire. On te prévient au moins 30 jours avant que ça devienne payant.'),
            ('0 € par utilisation', 'Jamais de commission. Ce que tu encaisses est entièrement à toi.'),
            ('Juste ton téléphone', 'Sans TPE, sans appareil et sans toucher à ta caisse.')],
    como_h2='Aussi simple que ça', como_sub='Depuis l’app, ou depuis klendar.app/panel sur ordinateur.',
    pasos=[('Tu publies', 'Une offre ou un événement, avec des idées pour ton type de commerce. Tu choisis le jour, l’heure et les places, et ça peut se répéter tout seul chaque semaine.',
            'L’écran de nouvelle offre : titre, description, photos, quand l’utiliser et la réduction.'),
           ('Les gens du coin le voient', 'Dans l’app et sur le site, ceux qui cherchent quoi faire près de chez eux. Ceux qui t’ont en favori reçoivent une alerte.',
            'La carte de Klendar avec les lieux à proximité et ce qu’ils proposent en ce moment.'),
           ('Tu valides', 'Ils te montrent leur QR code, tu le scannes avec la caméra et ils paient à ta caisse, comme d’habitude. Les places se décomptent toutes seules.',
            '« Utilisation valide ! » : l’offre, ce qu’il faut appliquer au client et son prénom.')],
    ideas_h2='Des idées pour ton commerce',
    ideas_sub='Quand tu publies, l’espace pro te propose celles de ton type de commerce : tu en touches une, tu l’ajustes et c’est prêt.',
    gremios=[
        ('Bars et restaurants', 'On dîne chez toi ce soir ?', [
            ('Tapa offerte avec la boisson', 'Du mardi au jeudi, de 17 h à 19 h. Ça se répète tout seul.'),
            ('Le menu du jour', 'Tu le publies chaque matin en une minute.'),
            ('Le match, c’est chez toi', 'Ceux qui cherchent où le regarder trouvent ton bar.')]),
        ('Cafés et boulangeries', 'Le petit-déj du jour, chez toi.', [
            ('Café et tartine', 'De 10 h à 12 h, à prix spécial en semaine.'),
            ('Le 10e café offert', 'Ta carte de fidélité, sans papier, sur son téléphone.'),
            ('Avant la fermeture', 'Ce qu’il te reste aujourd’hui, publié en deux touches.')]),
        ('Coiffure et esthétique', 'Quelqu’un cherche un créneau.', [
            ('−20 % sur la coupe cet après-midi', 'Tu fixes les créneaux ; quand ils sont pris, ça se ferme.'),
            ('Carnet de 5 séances', 'C’est toi qui encaisses, le téléphone tient le compte.'),
            ('Cadeau d’anniversaire', 'Une attention ce jour-là pour ceux qui t’ont en favori.')]),
        ('Salles de sport et studios', 'Le premier cours, c’est celui qui accroche.', [
            ('Cours ouvert', 'Samedi à 10 h, 12 places sur réservation.'),
            ('Première visite seulement', 'Une offre pour ceux qui ne te connaissent pas encore.'),
            ('Carnet de 10 cours', 'Fini les cartes en carton : chaque passage est scanné.')]),
        ('Boutiques', 'Qu’ils entrent voir les nouveautés.', [
            ('Nouvel arrivage', 'Une photo, et ceux qui t’ont en favori le voient.'),
            ('Le 2e article à moitié prix', 'Aujourd’hui, ce week-end ou quand tu veux.'),
            ('Un tampon par achat', 'Et une fois la carte remplie, sa récompense.')]),
        ('Salles et culture', 'Que personne ne l’apprenne trop tard.', [
            ('Ton événement, sur réservation', 'Ils réservent une place et montrent leur code à l’entrée.'),
            ('Liste d’attente', 'Si quelqu’un se désiste, la place passe au suivant.'),
            ('Ta programmation, suivie', 'Ceux qui la suivent reçoivent une alerte à chaque date.')]),
    ],
    desliza='Fais glisser pour en voir plus →',
    mas_h2='Et tout ça, inclus',
    mas=[('Favoris et alertes', 'Ceux qui t’enregistrent sont au courant des nouveautés et peuvent désactiver les alertes quand ils veulent.'),
         ('Cartes de fidélité', 'Sans papier : à chaque visite, un tampon sur son téléphone.'),
         ('Réservations et liste d’attente', 'Des places, des codes à l’entrée, et une place libérée passe au suivant.'),
         ('Tes chiffres', 'Vues, codes et utilisations de chaque publication.'),
         ('Ton équipe', 'La personne au comptoir valide, sans toucher au reste.'),
         ('En 8 langues', 'Ce que tu écris arrive traduit aux visiteurs du coin.')],
    dossier='Tout ce que fait Klendar, fonction par fonction (PDF, en espagnol)',
    preg_h2='Ce qu’on nous demande',
    preguntas=[
        ('Combien ça coûte ?',
         '<strong>Pour l’instant, rien.</strong> Le temps que Klendar se lance, c’est gratuit et on ne te demande pas de carte bancaire. '
         'Plus tard, ce sera payant : on te le dira au moins 30 jours à l’avance et rien n’est facturé tant que tu n’as pas choisi '
         'comment payer. Si ça ne vaut plus le coup pour toi, tu arrêtes : il n’y a pas d’engagement. Ce que ça coûtera, on te '
         'l’explique en personne, <a href="{mail}">sans obligation</a>. Et on ne prend jamais de commission par utilisation.'),
        ('Combien de temps pour démarrer ?',
         'L’inscription prend environ 10 minutes et, si tu veux, on la fait ensemble dans ton établissement. On la vérifie avant de la '
         'rendre publique, en général sous 24 à 48 heures. Publier une offre : une minute.'),
        ('De quoi j’ai besoin ?',
         'Un téléphone avec appareil photo (ou un ordinateur), ton numéro fiscal espagnol (NIF ou CIF), l’adresse de l’établissement, '
         'les horaires et quelques photos. Sans TPE, sans appareil et sans toucher à ta caisse.'),
        ('Et si personne ne vient ?',
         'On ne va pas te promettre des chiffres : on démarre. Quand tu publies, on prévient ceux qui t’ont en favori, '
         'et l’affiche avec QR code dans ton établissement fait venir tes habitués.'),
        ('Qui apparaît en premier dans l’app ?',
         'Personne ne peut payer pour apparaître en premier. Par défaut, l’ordre est « Recommandé » (le plus récent, la météo du jour '
         'et les goûts de chacun) et chacun peut le changer. Ce que tu paies ne compte pas.'),
        ('Et si je veux arrêter ?',
         'Quand tu veux, sans pénalité : tu peux mettre ton abonnement en pause, fermer quelques jours ou supprimer ton commerce '
         'depuis l’espace pro, et télécharger tes données avant.'),
        ('Qu’est-ce qu’on ne peut pas annoncer ?',
         'Le tabac, la vape et les jeux d’argent. Les boissons alcoolisées, oui, dans le respect de la réglementation. Le côté '
         'juridique est dans les <a href="/negocios">conditions pour les commerces</a>.'),
    ],
    fin_h2='On te montre ça en cinq minutes ?',
    fin_p='On passe dans ton établissement ou on regarde ensemble en visio, et si ça te plaît, on te laisse tout configuré.',
    pie='Tu as déjà un compte ? <a href="/panel">Accède à ton espace pro</a>. Tu es une mairie, une association ou une ONG ? <a href="/para-entidades">Pour vous, c’est gratuit</a>.',
    asunto='J’aimerais que vous me montriez Klendar',
    cuerpo='Bonjour,\n\nJ’aimerais que vous me montriez Klendar.\n\nCommerce : \nVille : \nTéléphone : \nMeilleure heure pour m’appeler : \n',
    wa='Bonjour. J’ai un commerce et j’aimerais voir comment fonctionne Klendar.',
  ),
  'de': dict(
    pestana='Für Geschäfte · Klendar',
    desc='Veröffentliche Angebote und Events in einer Minute und lass dich von Leuten in der Nähe finden. Jetzt kostenlos, ohne Provision pro Einlösung und ohne Mindestlaufzeit.',
    etiqueta='Klendar für Geschäfte',
    h1='Neue Kundschaft, volle Events und Leute, die wiederkommen.',
    lead='Du veröffentlichst in einer Minute ein Angebot oder ein Event, und es sehen <strong>Leute in der Nähe, die etwas unternehmen wollen</strong>. Sie kommen vorbei, zeigen dir ihren Code, und du prüfst ihn mit deinem Handy.',
    alta='Mein Geschäft anmelden', llamar='Anrufen',
    nota='<strong>Jetzt kostenlos</strong>, solange wir starten · Ohne Provision pro Einlösung · Ohne Mindestlaufzeit',
    alt_portada='Ein Angebot in Klendar: „2 für 1 auf Pizza am Stück“ bei Forno Nata, 6 Minuten zu Fuß, mit Countdown, den freien Plätzen und dem Button „Code holen“.',
    cifras=[('Jetzt kostenlos', 'Solange wir starten, und ohne Karte. Bevor es etwas kostet, sagen wir dir mindestens 30 Tage vorher Bescheid.'),
            ('0 € pro Einlösung', 'Wir nehmen nie Provision. Was du kassierst, gehört ganz dir.'),
            ('Nur dein Handy', 'Ohne Kartenterminal, ohne Geräte und ohne Eingriff in deine Kasse.')],
    como_h2='So einfach geht’s', como_sub='In der App oder am Computer unter klendar.app/panel.',
    pasos=[('Du veröffentlichst', 'Ein Angebot oder ein Event, mit Ideen für deine Art von Geschäft. Du legst Tag, Uhrzeit und Plätze fest, und es kann sich jede Woche von selbst wiederholen.',
            'Der Bildschirm für ein neues Angebot: Titel, Beschreibung, Fotos, wann es eingelöst werden kann, und der Rabatt.'),
           ('Leute in der Nähe sehen es', 'In der App und im Web: alle, die in der Nähe etwas unternehmen wollen. Wer dich in den Favoriten hat, bekommt eine Mitteilung.',
            'Die Klendar-Karte mit Orten in der Nähe und dem, was sie gerade anbieten.'),
           ('Du prüfst den Code', 'Sie zeigen dir ihren QR-Code, du scannst ihn mit der Kamera, und bezahlt wird an deiner Kasse wie immer. Die Plätze zählen von selbst herunter.',
            '„Einlösung gültig!“: das Angebot, was für den Kunden gilt, und sein Name.')],
    ideas_h2='Ideen für dein Geschäft',
    ideas_sub='Beim Veröffentlichen schlägt dir das Dashboard die passenden für deine Art von Geschäft vor: antippen, anpassen, fertig.',
    gremios=[
        ('Bars und Restaurants', 'Heute Abend bei dir essen?', [
            ('Gratis-Tapa zum Getränk', 'Dienstag bis Donnerstag, 17:00 bis 19:00 Uhr. Wiederholt sich von selbst.'),
            ('Das Tagesmenü', 'Jeden Morgen in einer Minute veröffentlicht.'),
            ('Das Spiel läuft bei dir', 'Wer einen Ort zum Schauen sucht, findet dein Lokal.')]),
        ('Cafés und Bäckereien', 'Das Frühstück heute bei dir.', [
            ('Kaffee und Toast', '10:00 bis 12:00 Uhr, unter der Woche zum Sonderpreis.'),
            ('Der zehnte Kaffee gratis', 'Deine Stempelkarte, ohne Papier, auf ihrem Handy.'),
            ('Vor Ladenschluss', 'Was heute übrig ist, mit zwei Tippern veröffentlicht.')]),
        ('Friseur und Kosmetik', 'Gerade sucht jemand einen Termin.', [
            ('−20 % auf den Haarschnitt heute Nachmittag', 'Du legst die freien Termine fest; sind sie voll, ist Schluss.'),
            ('5er-Karte', 'Du kassierst, das Handy zählt mit.'),
            ('Geburtstagsgeschenk', 'Eine kleine Aufmerksamkeit am großen Tag für alle, die dich in den Favoriten haben.')]),
        ('Fitness und Kurse', 'Die erste Stunde entscheidet.', [
            ('Offene Stunde', 'Samstag um 10:00 Uhr, 12 Plätze mit Reservierung.'),
            ('Nur beim ersten Besuch', 'Ein Angebot für alle, die dich noch nicht kennen.'),
            ('10er-Karte', 'Keine Pappkarten mehr: Jeder Besuch wird gescannt.')]),
        ('Läden', 'Damit sie reinkommen und Neues entdecken.', [
            ('Neue Ware ist da', 'Ein Foto, und alle, die dich in den Favoriten haben, sehen es.'),
            ('Zweites Teil zum halben Preis', 'Heute, dieses Wochenende oder wann du willst.'),
            ('Ein Stempel pro Einkauf', 'Und ist die Karte voll, gibt’s die Prämie.')]),
        ('Bühnen und Kultur', 'Damit keiner zu spät davon erfährt.', [
            ('Dein Event mit Reservierung', 'Sie reservieren einen Platz und zeigen ihren Code am Eingang.'),
            ('Warteliste', 'Sagt jemand ab, geht der Platz an den Nächsten.'),
            ('Deine Reihe mit Followern', 'Wer ihr folgt, bekommt zu jedem Termin eine Mitteilung.')]),
    ],
    desliza='Wischen für mehr →',
    mas_h2='Und das alles inklusive',
    mas=[('Favoriten und Mitteilungen', 'Wer dich speichert, erfährt von Neuem und kann die Mitteilungen jederzeit ausschalten.'),
         ('Stempelkarten', 'Ohne Papier: bei jedem Besuch ein Stempel auf dem Handy.'),
         ('Reservierungen und Warteliste', 'Plätze, Codes am Eingang, und ein frei gewordener Platz geht an den Nächsten.'),
         ('Deine Zahlen', 'Aufrufe, Codes und Einlösungen jeder Veröffentlichung.'),
         ('Dein Team', 'Wer hinter der Theke steht, prüft Codes, ohne an den Rest zu kommen.'),
         ('In 8 Sprachen', 'Was du schreibst, kommt bei Besuchern der Gegend übersetzt an.')],
    dossier='Alles, was Klendar kann, Funktion für Funktion (PDF, auf Spanisch)',
    preg_h2='Was man uns fragt',
    preguntas=[
        ('Was kostet es?',
         '<strong>Im Moment nichts.</strong> Solange Klendar startet, ist es kostenlos, und wir fragen nicht nach einer Karte. '
         'Später wird es kostenpflichtig: Wir sagen es dir mindestens 30 Tage vorher, und es wird nichts berechnet, bis du eine '
         'Zahlungsart wählst. Lohnt es sich dann für dich nicht, hörst du auf: keine Mindestlaufzeit. Was es kosten wird, erklären '
         'wir dir persönlich, <a href="{mail}">unverbindlich</a>. Und wir nehmen nie Provision pro Einlösung.'),
        ('Wie lange dauert der Start?',
         'Die Anmeldung dauert etwa 10 Minuten, und wenn du willst, machen wir sie gemeinsam bei dir vor Ort. Wir prüfen sie, bevor '
         'sie öffentlich wird, meist innerhalb von 24–48 Stunden. Ein Angebot veröffentlichen: eine Minute.'),
        ('Was brauche ich?',
         'Ein Handy mit Kamera (oder einen Computer), deine spanische Steuernummer (NIF oder CIF), die Adresse deines Lokals, '
         'die Öffnungszeiten und ein paar Fotos. Ohne Kartenterminal, ohne Geräte und ohne Eingriff in deine Kasse.'),
        ('Und wenn niemand kommt?',
         'Zahlen versprechen wir dir nicht: Wir fangen gerade an. Wenn du etwas veröffentlichst, benachrichtigen wir alle, die dich '
         'in den Favoriten haben, und das Plakat mit QR-Code in deinem Lokal bringt deine Stammkundschaft dazu.'),
        ('Wer steht in der App zuerst?',
         'Niemand kann dafür zahlen, weiter oben zu stehen. Standardmäßig ist die Reihenfolge „Empfohlen“ (das Neueste, das heutige '
         'Wetter und die Interessen jeder Person), und alle können sie ändern. Was du zahlst, zählt nicht.'),
        ('Und wenn ich aufhören will?',
         'Wann du willst, ohne Strafe: Du kannst dein Abo pausieren, ein paar Tage schließen oder dein Geschäft im Dashboard löschen '
         'und vorher deine Daten herunterladen.'),
        ('Was darf nicht beworben werden?',
         'Tabak, E-Zigaretten und Glücksspiel. Alkoholische Getränke ja, im Rahmen der Vorschriften. Das Rechtliche steht in den '
         '<a href="/negocios">Bedingungen für Geschäfte</a>.'),
    ],
    fin_h2='Sollen wir es dir in fünf Minuten zeigen?',
    fin_p='Wir kommen bei dir vorbei oder zeigen es dir per Videoanruf, und wenn es dich überzeugt, richten wir alles für dich ein.',
    pie='Du hast schon ein Konto? <a href="/panel">Zu deinem Dashboard</a>. Du bist eine Gemeinde, ein Verein oder eine NGO? <a href="/para-entidades">Für euch ist es kostenlos</a>.',
    asunto='Bitte zeigt mir Klendar',
    cuerpo='Hallo,\n\nich würde mir Klendar gern zeigen lassen.\n\nGeschäft: \nStadt: \nTelefon: \nBeste Zeit für einen Anruf: \n',
    wa='Hallo. Ich habe ein Geschäft und würde gern sehen, wie Klendar funktioniert.',
  ),
  'it': dict(
    pestana='Per le attività · Klendar',
    desc='Pubblica offerte ed eventi in un minuto e fatti trovare da chi è nei dintorni. Ora gratis, senza commissioni per riscatto e senza vincoli.',
    etiqueta='Klendar per le attività',
    h1='Clienti nuovi, eventi pieni e gente che torna.',
    lead='Pubblichi un’offerta o un evento in un minuto e lo vede <strong>chi è nei dintorni e cerca cosa fare</strong>. Arrivano, ti mostrano il loro codice e lo convalidi con il telefono.',
    alta='Registra la mia attività', llamar='Chiama',
    nota='<strong>Ora, gratis</strong> mentre partiamo · Senza commissioni per riscatto · Senza vincoli',
    alt_portada='Un’offerta su Klendar: «2x1 sulla pizza al taglio» da Forno Nata, a 6 minuti a piedi, con il conto alla rovescia, i posti rimasti e il pulsante «Ottieni il codice».',
    cifras=[('Ora, gratis', 'Mentre partiamo, e senza carta. Ti avvisiamo almeno 30 giorni prima che diventi a pagamento.'),
            ('0 € per riscatto', 'Non prendiamo mai commissioni. Quello che incassi è tutto tuo.'),
            ('Solo il tuo telefono', 'Senza POS, senza apparecchi e senza toccare la tua cassa.')],
    como_h2='Facile così', como_sub='Dall’app o da klendar.app/panel sul computer.',
    pasos=[('Pubblichi', 'Un’offerta o un evento, con idee per il tuo tipo di attività. Scegli tu giorno, ora e posti, e può ripetersi da sola ogni settimana.',
            'La schermata di nuova offerta: titolo, descrizione, foto, quando si può riscattare e lo sconto.'),
           ('Lo vedono nei dintorni', 'Nell’app e sul sito, chi cerca cosa fare nei dintorni. Chi ti ha tra i preferiti riceve un avviso.',
            'La mappa di Klendar con i posti vicini e quello che offrono adesso.'),
           ('Lo convalidi', 'Ti mostrano il loro codice QR, lo scansioni con la fotocamera e ti pagano alla tua cassa, come sempre. I posti scendono da soli.',
            '«Riscatto valido!»: l’offerta, cosa applicare al cliente e il suo nome.')],
    ideas_h2='Idee per la tua attività',
    ideas_sub='Quando pubblichi, il pannello ti propone quelle del tuo tipo di attività: ne tocchi una, la sistemi e via.',
    gremios=[
        ('Bar e ristoranti', 'Stasera si cena da te?', [
            ('Tapa gratis con la consumazione', 'Da martedì a giovedì, dalle 17:00 alle 19:00. Si ripete da sola.'),
            ('Il menù del giorno', 'Lo pubblichi ogni mattina in un minuto.'),
            ('La partita la trasmetti tu', 'Chi cerca dove vederla trova il tuo locale.')]),
        ('Caffetterie e panetterie', 'La colazione di oggi, da te.', [
            ('Caffè e toast', 'Dalle 10:00 alle 12:00, a un prezzo speciale nei giorni feriali.'),
            ('Al decimo caffè, uno gratis', 'La tua tessera timbri, senza carta e sul suo telefono.'),
            ('Prima di chiudere', 'Quello che ti resta oggi, pubblicato in due tocchi.')]),
        ('Parrucchieri ed estetica', 'C’è qualcuno che cerca un appuntamento.', [
            ('−20 % sul taglio questo pomeriggio', 'Tu metti gli orari liberi; quando si riempiono, si chiude.'),
            ('Carnet da 5 sedute', 'Lo incassi tu e il telefono tiene il conto.'),
            ('Regalo di compleanno', 'Un pensiero quel giorno per chi ti ha tra i preferiti.')]),
        ('Palestre e studi', 'La prima lezione è quella che conquista.', [
            ('Lezione aperta', 'Sabato alle 10:00, 12 posti su prenotazione.'),
            ('Solo prima visita', 'Un’offerta per chi non ti conosce ancora.'),
            ('Carnet da 10 lezioni', 'Niente tessere di cartone: ogni ingresso, scansionato.')]),
        ('Negozi', 'Che entrino a vedere le novità.', [
            ('È arrivata merce nuova', 'Una foto, e la vede chi ti ha tra i preferiti.'),
            ('Il secondo pezzo a metà prezzo', 'Oggi, questo fine settimana o quando dici tu.'),
            ('Un timbro per acquisto', 'E a tessera completa, il suo premio.')]),
        ('Sale e cultura', 'Che nessuno lo scopra tardi.', [
            ('Il tuo evento, su prenotazione', 'Prenotano il posto e mostrano il codice all’ingresso.'),
            ('Lista d’attesa', 'Se qualcuno manca, il posto passa al successivo.'),
            ('La tua rassegna, seguita', 'Chi la segue riceve un avviso per ogni data.')]),
    ],
    desliza='Scorri per vederne altre →',
    mas_h2='E tutto questo, incluso',
    mas=[('Preferiti e avvisi', 'Chi ti salva viene a sapere le novità e può disattivare gli avvisi quando vuole.'),
         ('Tessere timbri', 'Senza carta: a ogni visita, un timbro sul suo telefono.'),
         ('Prenotazioni e lista d’attesa', 'Posti, codici all’ingresso e il posto libero passa al successivo.'),
         ('I tuoi numeri', 'Visualizzazioni, codici e riscatti di ogni pubblicazione.'),
         ('Il tuo team', 'Chi è al bancone convalida, senza toccare il resto.'),
         ('In 8 lingue', 'Quello che scrivi arriva tradotto a chi visita la zona.')],
    dossier='Tutto quello che fa Klendar, funzione per funzione (PDF, in spagnolo)',
    preg_h2='Quello che ci chiedono',
    preguntas=[
        ('Quanto costa?',
         '<strong>Per ora, niente.</strong> Mentre Klendar parte è gratis e non ti chiediamo la carta. Più avanti sarà a pagamento: '
         'te lo diremo con almeno 30 giorni di anticipo e non si paga nulla finché non scegli come pagare. Se allora non ti conviene, '
         'lasci: non ci sono vincoli. Quanto costerà te lo spieghiamo di persona, <a href="{mail}">senza impegno</a>. '
         'E non prendiamo mai commissioni per riscatto.'),
        ('Quanto ci vuole per iniziare?',
         'La registrazione richiede circa 10 minuti e, se vuoi, la facciamo insieme nel tuo locale. La controlliamo prima di renderla '
         'pubblica, di solito in 24–48 ore. Pubblicare un’offerta, un minuto.'),
        ('Cosa mi serve?',
         'Un telefono con fotocamera (o un computer), il codice fiscale spagnolo (NIF o CIF), l’indirizzo del locale, gli orari e un '
         'paio di foto. Senza POS, senza apparecchi e senza toccare la tua cassa.'),
        ('E se non viene nessuno?',
         'Non ti promettiamo numeri: stiamo iniziando. Quando pubblichi avvisiamo chi ti ha tra i preferiti, '
         'e il cartello con QR nel tuo locale porta i tuoi clienti di sempre.'),
        ('Chi esce prima nell’app?',
         'Nessuno può pagare per uscire prima. Di base l’ordine è «Consigliato» (le novità, il meteo di oggi e i gusti di ciascuno) '
         'e ognuno può cambiarlo. Quello che paghi non conta.'),
        ('E se voglio smettere?',
         'Quando vuoi, senza penali: puoi mettere in pausa il piano, chiudere qualche giorno o eliminare l’attività dal pannello, '
         'e prima scaricare i tuoi dati.'),
        ('Cosa non si può pubblicizzare?',
         'Tabacco, svapo e scommesse. Le bevande alcoliche sì, nel rispetto delle norme. La parte legale, nelle '
         '<a href="/negocios">condizioni per le attività</a>.'),
    ],
    fin_h2='Te lo mostriamo in cinque minuti?',
    fin_p='Passiamo dal tuo locale o lo vediamo in videochiamata, e se ti convince te lo lasciamo già pronto.',
    pie='Hai già un account? <a href="/panel">Entra nel tuo pannello</a>. Sei un comune, un’associazione o una ONG? <a href="/para-entidades">Per voi è gratis</a>.',
    asunto='Vorrei che mi mostraste Klendar',
    cuerpo='Ciao,\n\nmi piacerebbe che mi mostraste Klendar.\n\nAttività: \nCittà: \nTelefono: \nOrario migliore per chiamare: \n',
    wa='Ciao. Ho un’attività e vorrei vedere come funziona Klendar.',
  ),
}


def _fr(x):
    """En francés, espacio que no se parte antes de ? ! : ; » y después de «."""
    if isinstance(x, str):
        x = re.sub(r' ([?!:;»])', '\u00a0\\1', x)
        return x.replace('« ', '«\u00a0')
    if isinstance(x, list):
        return [_fr(y) for y in x]
    if isinstance(x, tuple):
        return tuple(_fr(y) for y in x)
    return x


TEXTOS['fr'] = {k: _fr(v) for k, v in TEXTOS['fr'].items()}
assert set(TEXTOS) == set(IDIOMAS), 'negocios_pagina.py: falta un idioma'
for _l, _t in TEXTOS.items():
    assert set(_t) == set(TEXTOS['es']), f'negocios_pagina.py: en {_l} sobran o faltan claves'
    # Ni fechas ni precios (decisión del 22-12-2026): solo «0 €».
    _todo = repr(_t)
    assert not re.search(r'20[2-9]\d|\d+[.,]\d\d\s*€|€\s*\d+[.,]\d|IVA|VAT', _todo), f'negocios_pagina.py: una fecha o un precio en {_l}'

ICONO_WA = ('<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.6-4.7A8.5 8.5 0 1 1 7.8 19.6z"/>'
            '<path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-1 .9c-1-.4-1.9-1.3-2.3-2.3l.9-1-1-2z"/></svg>')
ICONO_TEL = ('<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
             'stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>')


def _q(s):
    return urllib.parse.quote(s, safe='')


def cuerpo(l):
    """El <main> de la página en `l`, con los enlaces escritos en español (build_pages.py los relocaliza)."""
    t = TEXTOS[l]
    mail = f'mailto:{CORREO}?subject={_q(t["asunto"])}&amp;body={_q(t["cuerpo"])}'
    wa = f'https://wa.me/{DIGITOS}?text={_q(t["wa"])}'
    tel = f'tel:+{DIGITOS}'
    botones = f'''<div class="neg-botones">
    <a class="pill accent" href="/alta">{t['alta']}</a>
    <span class="neg-dos"><a class="pill ghost" href="{wa}" target="_blank" rel="noopener">{ICONO_WA}WhatsApp</a>
    <a class="pill ghost" href="{tel}">{ICONO_TEL}{t['llamar']}</a></span>
  </div>'''
    cifras = ''.join(f'<div class="neg-cifra"><b>{b}</b><span>{s}</span></div>' for b, s in t['cifras'])
    imgs = ('negocio-publicar', 'map', 'negocio-valido')
    pasos = ''.join(
        f'''    <li class="neg-paso"><div><h3>{h}</h3><p>{p}</p></div>
      <figure><img src="/assets/screens/{img}.webp" width="540" height="1212" loading="lazy" alt="{alt}"></figure></li>
''' for (h, p, alt), img in zip(t['pasos'], imgs))
    gremios = ''.join(
        f'''<article class="neg-gremio"><p class="neg-etiqueta">{eti}</p><h3>{h}</h3><ul>'''
        + ''.join(f'<li><b>{ti}</b>{d}</li>' for ti, d in ideas) + '</ul></article>\n'
        for eti, h, ideas in t['gremios'])
    mas = ''.join(f'<div><b>{ti}</b><span>{d}</span></div>' for ti, d in t['mas'])
    preguntas = ''.join(f'<details><summary>{q}</summary><p>{a.replace("{mail}", mail)}</p></details>\n' for q, a in t['preguntas'])
    hl = '' if l == 'es' else ' hreflang="es"'
    html = f'''
<main class="neg" id="contenido">

<section class="neg-portada" aria-labelledby="neg-titulo">
  <div>
    <p class="neg-etiqueta">{t['etiqueta']}</p>
    <h1 id="neg-titulo">{t['h1']}</h1>
    <p class="neg-lead">{t['lead']}</p>
    {botones}
    <p class="neg-nota">{t['nota']}</p>
  </div>
  <figure class="neg-movil"><img src="/assets/screens/negocio-descubre.webp" width="540" height="1212" alt="{t['alt_portada']}" fetchpriority="high"></figure>
</section>

<div class="neg-cifras">{cifras}</div>

<section aria-labelledby="neg-como">
  <h2 id="neg-como">{t['como_h2']}</h2>
  <p class="neg-sub">{t['como_sub']}</p>
  <ol class="neg-pasos">
{pasos}  </ol>
</section>

<section aria-labelledby="neg-ideas">
  <h2 id="neg-ideas">{t['ideas_h2']}</h2>
  <p class="neg-sub">{t['ideas_sub']}</p>
  <div class="neg-ideas" tabindex="0" role="region" aria-labelledby="neg-ideas">
{gremios}  </div>
  <p class="neg-desliza">{t['desliza']}</p>
</section>

<section aria-labelledby="neg-mas">
  <h2 id="neg-mas">{t['mas_h2']}</h2>
  <div class="neg-mas">{mas}</div>
  <p class="neg-enlace"><a href="{DOSSIER}"{hl}>{t['dossier']}</a></p>
</section>

<section class="neg-preguntas" aria-labelledby="neg-preg">
  <h2 id="neg-preg">{t['preg_h2']}</h2>
{preguntas}</section>

<section class="neg-final" aria-labelledby="neg-fin">
  <h2 id="neg-fin">{t['fin_h2']}</h2>
  <p>{t['fin_p']}</p>
  {botones}
  <p class="neg-datos"><a href="{tel}">{TEL}</a> · <a href="{mail}">{CORREO}</a></p>
</section>

<p class="neg-pie">{t['pie']}</p>
</main>
'''
    # El panel, en el idioma de la página (como la cabecera: /panel?lang=fr).
    return html if l == 'es' else html.replace('href="/panel"', f'href="/panel?lang={l}"')
