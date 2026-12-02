// Marcas de la tanda A (las mismas que la app y la base, migración
// 20261119100000): rango de precio del local, «¿Hay sitio ahora?», «Ideal
// para ir solo», edad recomendada con niños, requisito de carné, «Solidario»
// y «Escúchalo antes».
//
// Los filtros van por los mismos `traits` que «El sitio» (offer_traits), con
// identificadores que solo sirven para filtrar: solo · charity ·
// entity («Agenda pública», migración 20261130100000) ·
// age_0_3 / age_4_8 / age_9_12 / age_13_17 · card_student / card_youth /
// card_senior · price_is_1 / price_is_2 / price_is_3 (€, €€ y €€€, varios
// con «o»; el price_le_N de antes, «hasta €€», sigue valiendo en la base).
//
// Sirve igual para el navegador (script clásico: deja `KlendarMarcas` en
// `window`) y para las Pages Functions (`import KM from
// '../../assets/marcas.js'`), como assets/zona.js.
// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
(function () {
  'use strict';
  // «Tu cuenta» y el panel, en un idioma sin tabla propia (catalán, francés…):
  // la española, pasada por el diccionario que ha cargado /assets/i18n.js.
  const klBi = (x, lang) => (lang === 'en' && !globalThis.KL_WEB ? x.en : globalThis.KL_TABLA ? globalThis.KL_TABLA(x.es, globalThis.KL_WEB ? globalThis.KL_WEB.lang : lang) : x.es);
  const klLoc = (lang) => (globalThis.KL_LOCALE ? globalThis.KL_LOCALE(globalThis.KL_WEB ? globalThis.KL_WEB.lang : lang) : KLW.t(lang === 'en', 'es-ES', 'en-GB'));

  const T = {
    es: {
      price: ['Económico', 'Precio medio', 'Caro', 'Muy caro'],
      priceTitle: 'Rango de precio', priceNone: 'Sin indicar',
      priceHint: 'Lo que suele gastar una persona en tu local.',
      priceA11y: 'Rango de precio: ',
      crowd: { quiet: 'Hay sitio', lively: 'Casi lleno', full: 'Lleno' },
      crowdTitle: '¿Hay sitio ahora?',
      crowdSettingHint: 'Cualquiera de tu equipo marca desde Mi negocio, con un toque, cómo está el local: Hay sitio, Casi lleno o Lleno. Sale en tu ficha y en el mapa mientras estás abierto, y se quita solo a las 2 horas. Con el aforo en directo, se pone solo.',
      agoNow: 'ahora mismo', agoMin: (n) => `hace ${n} min`, agoH: (n) => `hace ${n} h`,
      crowdNowA11y: (l, a) => `Ahora: ${l}, ${a}`,
      solo: 'Ideal para ir solo',
      soloHint: 'Planes en los que se está a gusto sin compañía o se conoce gente: una cata en barra, un taller, un club de lectura.',
      charity: 'Solidario', charityHint: 'Benéfico o a favor de una causa del barrio.',
      entity: 'Agenda pública', entityHint: 'Solo lo que publican ayuntamientos, juntas de distrito, asociaciones y ONG.',
      kidAgesTitle: 'Edad recomendada',
      kidAgesHint: 'Puedes marcar varias. Sin marcar ninguna, vale para cualquier edad.',
      kidAge: (r) => `${r} años`, kidAgesLine: (a) => `Edad recomendada: ${a}`,
      cardTitle: '¿Pide carné?',
      cardHint: 'Solo para quien lo enseñe. Klendar no lo comprueba: lo mira tu equipo en la puerta (el escáner se lo recuerda).',
      card: { student: 'Con carné de estudiante', youth: 'Con carné joven', senior: 'Mayores de 65' },
      cardFor: { student: 'Estudiantes', youth: 'Jóvenes', senior: 'Mayores' },
      cardDoc: { student: 'el carné de estudiante', youth: 'el carné joven', senior: 'el DNI (mayores de 65)' },
      or: 'o', cardChecked: 'Lo comprueba el local, no Klendar.',
      cardBring: (d) => `Lleva ${d}: te lo pedirán en el local.`, cardAsk: (d) => `Pide ${d}`,
      listenTitle: 'Escúchalo antes', listenField: 'Escúchalo antes (opcional)',
      listenHint: 'Para conciertos y sesiones: un enlace de Spotify, YouTube, SoundCloud, Apple Music o Bandcamp. En la ficha sale un botón para escucharlo.',
      listenInvalid: 'Solo enlaces de Spotify, YouTube, SoundCloud, Apple Music o Bandcamp.',
      listenOn: (s) => `Escúchalo en ${s}`, listenWillSay: (l) => `En la ficha: «${l}»`,
      opensOutside: 'Se abre fuera de Klendar',
      fPriceLevel: 'Precio del local', fUpTo: (s) => `Hasta ${s}`,
      fPriceHint: 'Lo que marca cada local: € económico, €⁠€ precio medio, €⁠€⁠€ caro o más. Marca uno o varios.',
      fCards: 'Descuentos para', fAny: 'Cualquiera',
      fKidAges: 'Edad de los niños', fKidAgesHint: 'Planes para todas las edades que marques.',
      // «Para ir» (migración 20261293100000 de la app, §4zzz-parair).
      paraIr: 'Para ir', dress: 'Vestimenta',
      dressOpt: { casual: 'Informal', smart: 'Arreglado', elegant: 'Elegante', themed: 'Temática' },
      themeLabel: 'Temática: ¿cuál?', themeHint: 'Años 80, todo de blanco, disfraces…',
      dressLine: (value) => `Vestimenta: ${value}`, themedLine: (theme) => `Vestimenta: temática (${theme})`,
      banned: 'No se permite…', bannedLine: (list) => `No se permite: ${list}`,
      bannedOpt: { flip_flops: 'Chanclas', sportswear: 'Ropa deportiva', trainers: 'Zapatillas deportivas', caps: 'Gorras', shorts: 'Pantalón corto', sleeveless: 'Camisetas de tirantes', football_shirts: 'Camisetas de fútbol' },
      music: 'Música', musicLine: (list) => `Música: ${list}`,
      musicHint: 'Lo que pone cada local o cada plan. Marca uno o varios.',
      musicOpt: { live: 'En directo', commercial: 'Comercial y remember', reggaeton: 'Reguetón y urbano', latin: 'Latina y salsa', pop: 'Pop', rock: 'Rock', indie: 'Indie', techno: 'Techno y electrónica', house: 'House', hiphop: 'Hip hop y rap', flamenco: 'Flamenco', jazz: 'Jazz y blues', classical: 'Clásica' },
      minAge: 'Edad mínima', ageAny: 'Cualquier edad', ageBadge: (age) => `+${age}`, ageA11y: (age) => `${age} años o más`,
      ageLine: (age) => `Edad mínima: ${age} años`,
      ageVenueNote: 'Lo comprueba el local, no Klendar. Lleva el DNI.', ageKlendarNote: 'Klendar lo comprueba con tu fecha de nacimiento.',
      ageHint18: 'Klendar lo comprueba con la fecha de nacimiento: sin 18 años no se consigue el código.',
      ageHintDoor: 'Klendar no lo comprueba: lo mira tu equipo en la puerta (el escáner se lo recuerda).',
      ageVenueFloor: (age) => `Tu local es +${age}: vale para todas tus publicaciones.`, ageScan: (age) => `Mira el DNI: +${age}`, ageBring: (age) => `Lleva el DNI: +${age}`,
      notes: 'Otros requisitos', notesHint: 'Se reserva el derecho de admisión, trae el DNI…',
      emptySummary: 'Vestimenta, música y edad', atVenue: (summary) => `En tu local: ${summary}`,
      venueHint: 'Lo de siempre de tu local. Cada publicación lo lleva, salvo que lo cambies en ella o sea en otro sitio.',
    },
    en: {
      price: ['Inexpensive', 'Moderate', 'Expensive', 'Very expensive'],
      priceTitle: 'Price range', priceNone: 'Not set',
      priceHint: 'What one person usually spends at your place.',
      priceA11y: 'Price range: ',
      crowd: { quiet: 'There’s room', lively: 'Nearly full', full: 'Full' },
      crowdTitle: 'Room right now?',
      crowdSettingHint: 'Anyone on your team can tap how busy it is from My business: There’s room, Nearly full or Full. It shows on your page and on the map while you’re open, and clears itself after 2 hours. With live capacity, it sets itself.',
      agoNow: 'just now', agoMin: (n) => `${n} min ago`, agoH: (n) => `${n} h ago`,
      crowdNowA11y: (l, a) => `Right now: ${l}, ${a}`,
      solo: 'Good for going solo',
      soloHint: 'Plans that are easy to enjoy on your own or to meet people at: a tasting at the bar, a workshop, a book club.',
      charity: 'Charity', charityHint: 'For charity or a local cause.',
      entity: 'Public listings', entityHint: 'Only what councils, district councils, associations and NGOs publish.',
      kidAgesTitle: 'Recommended age',
      kidAgesHint: 'You can tick more than one. With none ticked, it’s for any age.',
      kidAge: (r) => `Ages ${r}`, kidAgesLine: (a) => `Recommended age: ${a}`,
      cardTitle: 'ID needed?',
      cardHint: 'Only for people who show it. Klendar doesn’t check it: your team does at the door (the scanner reminds them).',
      card: { student: 'With a student card', youth: 'With a youth card', senior: 'Over 65s' },
      cardFor: { student: 'Students', youth: 'Young people', senior: 'Seniors' },
      cardDoc: { student: 'a student card', youth: 'a youth card', senior: 'ID (over 65s)' },
      or: 'or', cardChecked: 'The venue checks it, not Klendar.',
      cardBring: (d) => `Bring ${d}: you’ll be asked for it at the venue.`, cardAsk: (d) => `Ask for ${d}`,
      listenTitle: 'Listen first', listenField: 'Listen first (optional)',
      listenHint: 'For gigs and DJ sets: a Spotify, YouTube, SoundCloud, Apple Music or Bandcamp link. Your page gets a button to listen.',
      listenInvalid: 'Only Spotify, YouTube, SoundCloud, Apple Music or Bandcamp links.',
      listenOn: (s) => `Listen on ${s}`, listenWillSay: (l) => `On your page: “${l}”`,
      opensOutside: 'Opens outside Klendar',
      fPriceLevel: 'Venue price', fUpTo: (s) => `Up to ${s}`,
      fPriceHint: 'As each venue sets it: € inexpensive, €⁠€ moderate, €⁠€⁠€ expensive or more. Pick one or more.',
      fCards: 'Discounts for', fAny: 'Any',
      fKidAges: 'Children’s age', fKidAgesHint: 'Plans that suit every age you tick.',
      // «Para ir» (migración 20261293100000 de la app, §4zzz-parair).
      paraIr: 'Before you go', dress: 'Dress code',
      dressOpt: { casual: 'Casual', smart: 'Smart casual', elegant: 'Smart', themed: 'Themed' },
      themeLabel: 'Themed: which one?', themeHint: '80s, all white, fancy dress…',
      dressLine: (value) => `Dress code: ${value}`, themedLine: (theme) => `Dress code: themed (${theme})`,
      banned: 'Not allowed…', bannedLine: (list) => `Not allowed: ${list}`,
      bannedOpt: { flip_flops: 'Flip-flops', sportswear: 'Sportswear', trainers: 'Trainers', caps: 'Caps', shorts: 'Shorts', sleeveless: 'Vest tops', football_shirts: 'Football shirts' },
      music: 'Music', musicLine: (list) => `Music: ${list}`,
      musicHint: 'As each venue or plan sets it. Pick one or more.',
      musicOpt: { live: 'Live', commercial: 'Chart hits and throwbacks', reggaeton: 'Reggaeton and urban', latin: 'Latin and salsa', pop: 'Pop', rock: 'Rock', indie: 'Indie', techno: 'Techno and electronic', house: 'House', hiphop: 'Hip hop and rap', flamenco: 'Flamenco', jazz: 'Jazz and blues', classical: 'Classical' },
      minAge: 'Minimum age', ageAny: 'All ages', ageBadge: (age) => `${age}+`, ageA11y: (age) => `${age} or over`,
      ageLine: (age) => `Minimum age: ${age}`,
      ageVenueNote: 'The venue checks it, not Klendar. Bring ID.', ageKlendarNote: 'Klendar checks it with your date of birth.',
      ageHint18: 'Klendar checks it with the date of birth: under-18s can’t get the code.',
      ageHintDoor: 'Klendar doesn’t check it: your team does at the door (the scanner reminds them).',
      ageVenueFloor: (age) => `Your venue is ${age}+: it applies to all your publications.`, ageScan: (age) => `Check ID: ${age}+`, ageBring: (age) => `Bring ID: ${age}+`,
      notes: 'Other requirements', notesHint: 'Right of admission reserved, bring ID…',
      emptySummary: 'Dress code, music and age', atVenue: (summary) => `At your venue: ${summary}`,
      venueHint: 'What usually applies at your venue. Each publication uses it unless you change it there or it’s somewhere else.',
    },
  };
  const t = (lang) => klBi(T, lang);

  const KID_AGES = [['0_3', '0–3'], ['4_8', '4–8'], ['9_12', '9–12'], ['13_17', '13–17']];
  const CARDS = ['student', 'youth', 'senior'];
  const CROWD = ['quiet', 'lively', 'full'];

  // ── Rango de precio ───────────────────────────────────────────────────────
  const simbolo = (n) => (n >= 1 && n <= 4 ? '€'.repeat(n) : '');
  const significado = (n, lang) => t(lang).price[n - 1] || '';

  // ── «¿Hay sitio ahora?» ───────────────────────────────────────────────────
  function hace(iso, lang, ahora = Date.now()) {
    const m = Math.floor((ahora - Date.parse(iso)) / 60000);
    const x = t(lang);
    if (!(m >= 1)) return x.agoNow;
    return m < 60 ? x.agoMin(m) : x.agoH(Math.floor(m / 60));
  }
  const nivel = (l, lang) => t(lang).crowd[l] || '';

  // ── Carné ─────────────────────────────────────────────────────────────────
  const carnes = (lista) => CARDS.filter((c) => (lista || []).includes(c));
  function documentos(lista, lang) {
    const d = carnes(lista).map((c) => t(lang).cardDoc[c]);
    if (d.length <= 1) return d.join('');
    return `${d.slice(0, -1).join(', ')} ${t(lang).or} ${d[d.length - 1]}`;
  }

  // ── Edades ────────────────────────────────────────────────────────────────
  const edades = (lista) => KID_AGES.filter(([id]) => (lista || []).includes(id));
  const edadesTexto = (lista, lang) => edades(lista).map(([, r]) => t(lang).kidAge(r)).join(', ');

  // ── «Escúchalo antes» ─────────────────────────────────────────────────────
  // La misma expresión que `listen_url_ok` en la base y `ListenService` en la
  // app.
  const ESCUCHA = /^https:\/\/(open\.spotify\.com|spotify\.link|(www\.|m\.|music\.)?youtube\.com|youtu\.be|(www\.|m\.|on\.)?soundcloud\.com|music\.apple\.com|([a-z0-9-]+\.)?bandcamp\.com)(\/\S*)?$/i;
  // Trazados de Simple Icons (CC0), en una caja de 24 × 24.
  const SERVICIOS = {
    spotify: { nombre: 'Spotify', d: 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z' },
    youtube: { nombre: 'YouTube', d: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z' },
    soundcloud: { nombre: 'SoundCloud', d: 'M23.999 14.165c-.052 1.796-1.612 3.169-3.4 3.169h-8.18a.68.68 0 0 1-.675-.683V7.862a.747.747 0 0 1 .452-.724s.75-.513 2.333-.513a5.364 5.364 0 0 1 2.763.755 5.433 5.433 0 0 1 2.57 3.54c.282-.08.574-.121.868-.12.884 0 1.73.358 2.347.992s.948 1.49.922 2.373ZM10.721 8.421c.247 2.98.427 5.697 0 8.672a.264.264 0 0 1-.53 0c-.395-2.946-.22-5.718 0-8.672a.264.264 0 0 1 .53 0ZM9.072 9.448c.285 2.659.37 4.986-.006 7.655a.277.277 0 0 1-.55 0c-.331-2.63-.256-5.02 0-7.655a.277.277 0 0 1 .556 0Zm-1.663-.257c.27 2.726.39 5.171 0 7.904a.266.266 0 0 1-.532 0c-.38-2.69-.257-5.21 0-7.904a.266.266 0 0 1 .532 0Zm-1.647.77a26.108 26.108 0 0 1-.008 7.147.272.272 0 0 1-.542 0 27.955 27.955 0 0 1 0-7.147.275.275 0 0 1 .55 0Zm-1.67 1.769c.421 1.865.228 3.5-.029 5.388a.257.257 0 0 1-.514 0c-.21-1.858-.398-3.549 0-5.389a.272.272 0 0 1 .543 0Zm-1.655-.273c.388 1.897.26 3.508-.01 5.412-.026.28-.514.283-.54 0-.244-1.878-.347-3.54-.01-5.412a.283.283 0 0 1 .56 0Zm-1.668.911c.4 1.268.257 2.292-.026 3.572a.257.257 0 0 1-.514 0c-.241-1.262-.354-2.312-.023-3.572a.283.283 0 0 1 .563 0Z' },
    apple: { nombre: 'Apple Music', d: 'M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026-.747.043-1.49.123-2.193.4-1.336.53-2.3 1.452-2.865 2.78-.192.448-.292.925-.363 1.408-.056.392-.088.785-.1 1.18 0 .032-.007.062-.01.093v12.223c.01.14.017.283.027.424.05.815.154 1.624.497 2.373.65 1.42 1.738 2.353 3.234 2.801.42.127.856.187 1.293.228.555.053 1.11.06 1.667.06h11.03a12.5 12.5 0 001.57-.1c.822-.106 1.596-.35 2.295-.81a5.046 5.046 0 001.88-2.207c.186-.42.293-.87.37-1.324.113-.675.138-1.358.137-2.04-.002-3.8 0-7.595-.003-11.393zm-6.423 3.99v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.045-1.773-.6-1.943-1.536a1.88 1.88 0 011.038-2.022c.323-.16.67-.25 1.018-.324.378-.082.758-.153 1.134-.24.274-.063.457-.23.51-.516a.904.904 0 00.02-.193c0-1.815 0-3.63-.002-5.443a.725.725 0 00-.026-.185c-.04-.15-.15-.243-.304-.234-.16.01-.318.035-.475.066-.76.15-1.52.303-2.28.456l-2.325.47-1.374.278c-.016.003-.032.01-.048.013-.277.077-.377.203-.39.49-.002.042 0 .086 0 .13-.002 2.602 0 5.204-.003 7.805 0 .42-.047.836-.215 1.227-.278.64-.77 1.04-1.434 1.233-.35.1-.71.16-1.075.172-.96.036-1.755-.6-1.92-1.544-.14-.812.23-1.685 1.154-2.075.357-.15.73-.232 1.108-.31.287-.06.575-.116.86-.177.383-.083.583-.323.6-.714v-.15c0-2.96 0-5.922.002-8.882 0-.123.013-.25.042-.37.07-.285.273-.448.546-.518.255-.066.515-.112.774-.165.733-.15 1.466-.296 2.2-.444l2.27-.46c.67-.134 1.34-.27 2.01-.403.22-.043.442-.088.663-.106.31-.025.523.17.554.482.008.073.012.148.012.223.002 1.91.002 3.822 0 5.732z' },
    bandcamp: { nombre: 'Bandcamp', d: 'M0 18.75l7.437-13.5H24l-7.438 13.5H0z' },
  };

  /** Lo escrito, arreglado (sin espacios alrededor y con https://). */
  function normaliza(v) {
    let s = String(v || '').trim();
    if (!s) return '';
    if (/^http:\/\//i.test(s)) s = `https://${s.slice(7)}`;
    if (!/^https:\/\//i.test(s)) s = `https://${s}`;
    return s;
  }

  /** El servicio de un enlace válido ({id, nombre, d}) o null. */
  function servicio(url) {
    const v = String(url || '').trim();
    if (!v || v.length > 300 || !ESCUCHA.test(v)) return null;
    let host = '';
    try { host = new URL(v).hostname.toLowerCase(); } catch { return null; }
    const id = host.includes('spotify') ? 'spotify'
      : host.includes('youtu') ? 'youtube'
        : host.includes('soundcloud') ? 'soundcloud'
          : host === 'music.apple.com' ? 'apple'
            : host.endsWith('bandcamp.com') ? 'bandcamp' : '';
    return id ? { id, ...SERVICIOS[id] } : null;
  }

  /** El icono de un servicio, en SVG del color del texto. */
  const icono = (s, size = 18) => (s
    ? `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="currentColor" d="${s.d}"/></svg>`
    : '');

  // ── Filtros ───────────────────────────────────────────────────────────────
  const PRECIOS = [1, 2, 3];
  const precioDe = (traits) => PRECIOS.filter((l) => (traits || []).includes(`price_is_${l}`));
  const carneDe = (traits) => CARDS.find((c) => (traits || []).includes(`card_${c}`)) || '';
  const esMarca = (x) => x === 'solo' || x === 'charity' || x === 'entity' || /^(price_(le|is)_[1-3]|card_(student|youth|senior)|age_(0_3|4_8|9_12|13_17)|music_[a-z]+)$/.test(x);
  /** El nombre corto de un filtro de marca (para el resumen). */
  function nombreFiltro(x, lang) {
    const s = t(lang);
    if (x === 'solo') return s.solo;
    if (x === 'charity') return s.charity;
    if (x === 'entity') return s.entity;
    let m = /^price_is_([1-3])$/.exec(x);
    if (m) return '€'.repeat(+m[1]);
    m = /^price_le_([1-3])$/.exec(x);
    if (m) return m[1] === '1' ? '€' : s.fUpTo('€'.repeat(+m[1]));
    m = /^card_(\w+)$/.exec(x);
    if (m) return s.cardFor[m[1]] || '';
    m = /^music_(\w+)$/.exec(x);
    if (m) return s.musicOpt[m[1]] || '';
    m = /^age_(\w+)$/.exec(x);
    if (m) { const e = KID_AGES.find(([id]) => id === m[1]); return e ? s.kidAge(e[1]) : ''; }
    return '';
  }


  // ── «Para ir» (migración 20261293100000 de la app, §4zzz-parair) ─────────
  // Vestimenta, «No se permite…», música, edad mínima y otros requisitos. Lo
  // que llega de `offer_marks` (la publicación, con lo del local heredado) o
  // de `business_para_ir` (lo de siempre del local): `dress`, `dress_theme`,
  // `dress_banned`, `music`, `min_age`, `entry_notes`. Sin esas claves (una
  // base sin la migración), no hay nada que enseñar.
  const VESTIMENTA = ['casual', 'smart', 'elegant', 'themed'];
  const PROHIBIDO = ['flip_flops', 'sportswear', 'trainers', 'caps', 'shorts', 'sleeveless', 'football_shirts'];
  const MUSICA = ['live', 'commercial', 'reggaeton', 'latin', 'pop', 'rock', 'indie', 'techno', 'house', 'hiphop', 'flamenco', 'jazz', 'classical'];
  const EDADES = [16, 18, 21, 25];
  // Iconos de Material (checkroom, block, music_note, badge, info), 24 × 24.
  const IC_PARA_IR = {
    dress: 'M21.6 18.2 13 11.75v-.91c1.65-.49 2.8-2.17 2.43-4.05-.26-1.31-1.3-2.4-2.61-2.7C10.54 3.57 8.5 5.3 8.5 7.5h2c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5c0 .84-.69 1.52-1.53 1.5-.54-.01-.97.45-.97.99v1.76L2.4 18.2c-.77.58-.36 1.8.6 1.8h18c.96 0 1.37-1.22.6-1.8zM6 18l6-4.5 6 4.5H6z',
    banned: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8z',
    music: 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z',
    age: 'M20 7h-5V4c0-1.1-.9-2-2-2h-2c-1.1 0-2 .9-2 2v3H4c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zM11 4h2v5h-2V4zm9 16H4V9h5c0 1.1.9 2 2 2h2c1.1 0 2-.9 2-2h5v11zm-11-5.5c.83 0 1.5-.67 1.5-1.5s-.67-1.5-1.5-1.5-1.5.67-1.5 1.5.67 1.5 1.5 1.5zm2.08 1.72c-.64-.28-1.34-.43-2.08-.43s-1.44.15-2.08.43c-.56.24-.92.78-.92 1.39V18h6v-.39c0-.61-.36-1.15-.92-1.39zM13.5 16H18v-1.5h-4.5V16zm0-3H18v-1.5h-4.5V13z',
    notes: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  };
  const escP = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** En una frase, la lista en minúscula (en alemán, los nombres van en mayúscula). */
  const enFrase = (x, lang) => (lang === 'de' ? x : x.charAt(0).toLowerCase() + x.slice(1));
  /** Los estilos de música de una lista o de unos `traits` (`music_pop`), en su orden. */
  const musicas = (lista) => MUSICA.filter((m) => (lista || []).includes(m) || (lista || []).includes(`music_${m}`));
  const prohibidos = (lista) => PROHIBIDO.filter((m) => (lista || []).includes(m));
  /** La edad de una fila con su +18 y su `min_age` (como `min_age_of` en la base). */
  // De 14 a 99 (16, 18, 21, 25 u «Otra»; migración 20261295500000 de la app):
  // la suya si pasa de 18; si no, 18 con el +18; si no, la suya o nada.
  const edadValida = (e) => Number.isInteger(e) && e >= 14 && e <= 99;
  const edadDe = (adultos, min) => {
    const m = Number(min);
    if (edadValida(m) && m > 18) return m;
    if (adultos || m === 18) return 18;
    return edadValida(m) ? m : null;
  };
  /** La mayor de dos edades (la de la publicación y la del local), o null. */
  const edadMayor = (a, b) => (a && b ? Math.max(a, b) : a || b || null);
  /** La etiqueta de edad común («+18», «+21», «+25», «+16»; '' sin edad):
   * la misma en tarjetas, fichas, listas del panel y códigos (en la app,
   * `MinAge.label`). `min`: la `min_age` de la columna o la que ya vale
   * (`offer_marks`, `business_para_ir`); sin la migración, solo el +18. */
  const etiquetaEdad = (adultos, min, lang) => {
    const e = edadDe(adultos, min);
    return e ? t(lang).ageBadge(e) : '';
  };
  /** Lo que lee el lector de pantalla con la etiqueta («21 años o más»). */
  const etiquetaEdadA11y = (adultos, min, lang) => {
    const e = edadDe(adultos, min);
    return e ? t(lang).ageA11y(e) : '';
  };
  /** ¿Trae la respuesta lo de «Para ir»? (sin la migración, no). */
  const conParaIr = (m) => Boolean(m) && ('music' in m || 'dress' in m || 'min_age' in m);

  /** Las líneas de «Para ir»: [{id, texto, nota}] (vacío si no hay nada). */
  function paraIrLineas(m, lang) {
    if (!conParaIr(m)) return [];
    const x = t(lang);
    const out = [];
    const d = VESTIMENTA.includes(m.dress) ? m.dress : '';
    if (d === 'themed' && m.dress_theme) out.push({ id: 'dress', texto: x.themedLine(String(m.dress_theme)) });
    else if (d) out.push({ id: 'dress', texto: x.dressLine(x.dressOpt[d]) });
    const b = prohibidos(m.dress_banned);
    if (b.length) out.push({ id: 'banned', texto: x.bannedLine(b.map((k) => enFrase(x.bannedOpt[k], lang)).join(', ')) });
    const mu = musicas(m.music);
    if (mu.length) out.push({ id: 'music', texto: x.musicLine(mu.map((k) => x.musicOpt[k]).join(', ')) });
    const e = Number(m.min_age);
    if (edadValida(e)) out.push({ id: 'age', texto: x.ageLine(e), nota: e === 18 ? x.ageKlendarNote : x.ageVenueNote });
    const n = String(m.entry_notes || '').trim();
    if (n) out.push({ id: 'notes', texto: n, propio: true });
    return out;
  }

  /** «Para ir» en HTML: una lista con su icono (sin el título). `trNotas`:
   * la clave de «Traducir» de los otros requisitos (`offer:<id>:entry_notes`). */
  function paraIrHtml(m, lang, { trNotas = '' } = {}) {
    const lineas = paraIrLineas(m, lang);
    if (!lineas.length) return '';
    return `<ul class="para-ir">${lineas.map((l) => `<li class="para-ir-${l.id}"><svg class="ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="${IC_PARA_IR[l.id]}"/></svg><span><span${l.propio && trNotas ? ` data-tr="${escP(trNotas)}"` : ''}>${escP(l.texto)}</span>${l.nota ? `<small class="muted">${escP(l.nota)}</small>` : ''}</span></li>`).join('')}</ul>`;
  }

  /** La línea corta de «Para ir» (el bloque plegado del formulario):
   * «Elegante · Pop +1 · +21». `p`: {dress, theme, music, age}. */
  function paraIrResumen(p, lang) {
    const x = t(lang);
    const mu = musicas(p.music);
    return [
      p.dress === 'themed' && p.theme ? String(p.theme) : VESTIMENTA.includes(p.dress) ? x.dressOpt[p.dress] : '',
      mu.length ? `${x.musicOpt[mu[0]]}${mu.length > 1 ? ` +${mu.length - 1}` : ''}` : '',
      edadValida(Number(p.age)) ? x.ageBadge(Number(p.age)) : '',
    ].filter(Boolean).join(' · ');
  }

  const KlendarMarcas = {
    t, KID_AGES, CARDS, CROWD, PRECIOS,
    simbolo, significado, hace, nivel, carnes, documentos, edades, edadesTexto,
    ESCUCHA, SERVICIOS, normaliza, servicio, icono,
    precioDe, carneDe, esMarca, nombreFiltro,
    VESTIMENTA, PROHIBIDO, MUSICA, EDADES, IC_PARA_IR, musicas, prohibidos, edadDe, edadValida, edadMayor, etiquetaEdad, etiquetaEdadA11y, conParaIr,
    paraIrLineas, paraIrHtml, paraIrResumen,
  };
  globalThis.KlendarMarcas = KlendarMarcas;
  if (typeof module === 'object' && module && module.exports) module.exports = KlendarMarcas;
})();
