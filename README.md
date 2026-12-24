# klendar.app

Web pública de Klendar: landing, páginas legales y páginas de enlace (`/o/<id>`, `/b/<id>`, `/r/<código>`) que abren la app.

- Sitio estático servido por **GitHub Pages** con el dominio `klendar.app` (`CNAME`).
- `404.html` atiende los enlaces `/o`, `/b`, `/r` (GitHub Pages no tiene rutas dinámicas): intenta abrir la app y ofrece descargarla.
- `.well-known/assetlinks.json` — App Links de Android. Contiene las huellas del certificado de **debug** y del de **release** (`android/keys/klendar-release.jks` en el repo de la app, fuera de git).
- `.well-known/apple-app-site-association` — Universal Links de iOS y autorrelleno de contraseñas, con el Team ID `PJ9F5AMML5` (`tool/apple_ids.py` en el repo de la app).
- Las páginas legales se generan con `python build_legal.py` a partir de los textos en ese archivo (no editar los `.html` a mano). Quién es el titular (hoy la persona física; la SL cuando exista) se rellena solo en el bloque `TITULAR_DATOS` de arriba del script: con `tipo='empresa'` se niega a generar si falta algún dato. `python build_legal.py --vista-previa` genera en `tools/legal_preview/` cómo quedarán con una SL de ejemplo (no se publica). Guía completa: `docs/LEGAL_SL.md` en el repo de la app.

## Generar las páginas

- `python build_site.py` → landing ES (`index.html`), EN (`en.html`) y soporte EN (`en/support.html`). Textos en el dict `T` del script.
- `python build_legal.py` → páginas legales en ES (idioma que prevalece) y su traducción informativa en `/en/{legal-notice,privacy,terms,business-terms,cookies,community-guidelines,delete-account}/` con aviso de cortesía; el mapa de rutas ES↔EN está en `ALT` (`build_site.py`) y alimenta hreflang y el selector de idioma.
- **Novedades** (`/novedades`, `/en/whats-new`): lo nuevo de cada versión de la app, en 3 o 4 puntos por versión. Se escribe solo en `assets/novedades.json` (instrucciones dentro) y `python build_pages.py` pinta las dos páginas. La app descarga ese mismo JSON (Cuenta › Ayuda › Novedades): añadir una versión no pide compilarla. Cómo se publica una versión: `docs/RUNBOOK.md` de la app, §2-bis.
- Capturas de la app en `assets/screens/*.webp` (540 px de ancho, en español, también en `/en`; datos inventados): se rehacen desde la app con `python tool/store_screenshots.py web` (`docs/tiendas/CAPTURAS.md`) y, al cambiarlas, se sube su `?v=`.
- Idioma: `/` es ES; en la primera visita, si el navegador está en inglés, redirige a `/en` y se recuerda la elección del selector ES/EN (`localStorage.klendar_lang`). `hreflang` en todas las páginas.
  Francés, alemán e italiano van también a la versión inglesa y catalán, gallego y euskera a la española (`esOEn`).

- **Precios del plan: un interruptor**, `PRECIOS` en `functions/_lib/chrome.js` (apagado desde el 2026-11-11). Apagado: sin precio, cuota, IVA, prueba de 30 días ni fechas en la portada, Para negocios, Preguntas, Sobre, la guía PDF del kit y «Tu cuenta»; «Precios» fuera del menú, del pie y del sitemap. Desde el 24-12-2026 (Iván) el precio se cuenta así, como en el flyer: **«Ahora, nada. Más adelante será de pago: te avisaremos al menos 30 días antes y tú decides si sigues.»**; no se cobra nada hasta que el negocio elija cómo pagar; nunca comisión por canje ni permanencia; **nunca una fecha**. No se dice «gratis mientras arrancamos», «sin tarjeta», «lo que costará, en persona» ni «te lo dejamos montado». `/precios` dice eso (noindex). Encendido, `build_site.py` y `build_pages.py` se niegan a generar hasta que se rehagan los textos con precio. No toca los textos legales ni «Tu plan» del panel.
- **Para negocios** (`/para-negocios`, `/en/for-business`, `/fr/commerces`…): la página de los QR del kit, en los 8 idiomas; textos y HTML en `negocios_pagina.py`, estilos en `assets/negocios.css`, la escribe `python build_pages.py`.

## Direcciones sin barra al final (desde el 2026-11-11)

Iván: todas las direcciones van **sin barra final** (`/privacidad`, `/en/privacy`,
`/para-negocios`, `/cuenta/entrar`, `/panel/validar`); solo la portada es `/`.

- Cada página es un fichero `x.html` (no `x/index.html`): `privacidad.html`,
  `en/privacy.html`, `panel.html`… Cloudflare Pages sirve `x.html` en `/x`.
- Lo viejo sigue funcionando con **un solo 301** a la buena (con su `?…`; el
  `#…` lo conserva el navegador):
  - páginas estáticas (fuera de las Functions por su dirección exacta en
    `_routes.json`): una línea `/x/ /x 301` en `_redirects` (sin ella, Pages da
    un 308);
  - todo lo demás (`/descubre/`, `/cuenta/`, `/panel/`, `/x.html`,
    `/x/index.html`, `/privacy`, `/terms`, `/en/agenda/…`, `/hoy/`):
    `functions/_middleware.js` con `functions/_lib/direccion.js`.
  - **Excepción**: `/captcha/` se sigue sirviendo tal cual (200, regla `200` de
    `_redirects`): la app hasta la 0.1.7 abre `/captcha/` en una vista web que no
    deja salir de `/captcha/…`; un 301 rompería entrar y crear la cuenta.
- Una página estática nueva: su `x.html`, su dirección exacta en `exclude` de
  `_routes.json` y su `/x/ /x 301` en `_redirects`.
- `python tools/rutas_check.py` (pre-push) avisa de cualquier enlace propio con
  barra final y de lo que falte en `_routes.json`/`_redirects`;
  `python tools/rutas_check.py --vivo https://klendar.app` recorre la web de
  verdad (200 sin barra, canonical, hreflang, og:url y 301 de un salto desde lo viejo).
- Los títulos de la pestaña van todos como «Página · Klendar» (también la
  portada, «Sobre nosotros» y la tele): `tools/titulos_check.mjs`.

## Idiomas de «Tu cuenta» y del panel

«Tu cuenta» (`/cuenta`) y el panel (`/panel`) van en ocho idiomas: español (la
fuente), inglés y catalán, gallego, euskera, francés, alemán e italiano. El
admin y las páginas públicas, solo en español e inglés.

- El motor es `assets/i18n.js`: traduce lo que se ve con un diccionario
  español → idioma. El inglés va dentro de cada herramienta (`assets/cuenta/i18n.js`,
  `panel/i18n.js`); los demás, en `assets/cuenta/i18n/<lang>.js` y `panel/i18n/<lang>.js`,
  que solo se descargan si es el idioma elegido (los escribe el motor con
  `document.write` según `data-dic` de su `<script>`). Las claves admiten huecos
  (`'Quedan {n} plazas'`).
- Las fechas en gallego y euskera salen de un solo sitio, `assets/fechas.js` (Chrome no trae
  ninguno de los dos), para «Tu cuenta», el panel, la tele, las páginas públicas y las Functions.
  Al tocarlo: `python tools/web8_dic.py --web` y `node tools/fechas_idiomas_check.mjs`.
- En el código, `EN ? 'inglés' : 'español'` sigue igual: en un idioma nuevo se
  pinta el español y lo traduce el motor. `LANG`/`I18N.lang` es el idioma real
  (fechas con `Intl`, `profiles.locale`) y `PUB_EN`/`I18N.pub` dice qué versión de
  las páginas públicas enlazar.
- `python tools/i18n_missing.py --lang all` lista lo que falta en cada idioma
  (`--json` para los traductores) y `python tools/i18n_merge.py <cuenta|panel> <lang> <fichero.json>`
  mete las traducciones y sube el `data-dic-v`.

## Hosting

Desde 2026-09-16 la web se sirve con **Cloudflare Pages** (proyecto `klendar-web`,
cuenta dev@klendar.app), conectado a este repo: cada push a `main` despliega.
El DNS de klendar.app también está en Cloudflare (nameservers `chase`/`nelly`);
el dominio y el correo siguen en IONOS. GitHub Pages quedó desactivado (su
certificado nunca se emitió). `_redirects` manda www → apex; `_headers` añade
cabeceras de seguridad y `noindex` en `/admin`.

## Caché del borde (desde el 2026-11-18)

Las páginas públicas que pintan las Functions llaman a la base en cada visita
(Explorar y Descubre, de 8 a 15 llamadas; una ficha, de 5 a 20). Para que los
robots no saturen prod, `functions/_middleware.js` las sirve desde la caché de
Cloudflare (Cache API, `functions/_lib/cache.js`):

- **Qué**: `/o/`, `/b/`, `/a/`, agenda, hoy, colecciones, con niños, ofertas, provincias, guías,
  Explorar, Descubre, partidos, grupos, sorteos, cartel, historia, widget,
  `/m/` y los sitemaps (`EN_CACHE`), en los dos idiomas. Solo lo que la página
  declara `public` con `s-maxage`.
- **Cuánto**: fresco durante su `s-maxage` (de serie 5 min; Explorar y
  Descubre 3; agenda y colecciones 15; las fichas de oferta, como mucho 5) y luego, mientras se
  pinta la nueva por detrás, aún se sirve la vieja: 2 min Explorar y Descubre
  (5 en total), 10 las ofertas y los sorteos, 30 partidos, 1 h lo demás, 1 día
  los sitemaps.
  Los 404 (ids o direcciones que no existen) 2 min; los 301 públicos, 1 h. El
  navegador recibe su `Cache-Control` de siempre.
- **Nunca**: lo privado o `no-store`, con `Set-Cookie`, errores (5xx), 302,
  POST; ni lo pedido con sesión (`Authorization`, `x-klendar-sesion`) o con la
  cookie de la edad (`klendar_18`); ni una guía pintada con la zona
  aproximada de la conexión. `/cuenta`, `/panel` y `/admin` ni pasan por aquí.
- **Explorar y Descubre** (§4zzz-explorar del RUNBOOK): «Cerca de mí» va en la
  dirección como la celda de 5 km (`?celda=`, `assets/celda.js`), nunca el
  punto, así que es una clave más. Con la zona de la conexión o la cookie de
  la edad la página dice `private` al navegador y `x-klendar-borde:
  s-maxage=180` a la caché, que la guarda con la celda de esa zona
  (`__zona=`) y la respuesta a la edad (`__18=0|1`) en la clave.
- **Comprobarlo**: la cabecera `x-klendar-cache` (HIT, STALE, MISS o BYPASS):
  `curl -sI https://klendar.app/agenda/madrid | grep -i x-klendar-cache` dos
  veces (MISS y luego HIT; la caché es de cada centro de datos) y con
  `-H 'Cookie: klendar_18=1'`, siempre BYPASS (salvo en Explorar y
  Descubre). Las pruebas: `node tools/cache_borde_check.mjs` y
  `node tools/celda_check.mjs` (van en el pre-push); la medida, `node
  tools/celda_mide.mjs [otra copia de la web]`.
- **Purgar**: Cloudflare → `klendar.app` → **Caching** → **Configuration** →
  *Purge Everything* (o *Custom Purge* por dirección: la clave lleva detrás
  `?__borde=v3`, o `&__borde=v3` si ya tenía consulta), o cambiar `VERSION` en
  `functions/_lib/cache.js` y subir (lo guardado antes deja de valer).
- **Parámetros de rastreo** (desde el 26-11, RUNBOOK §4zzz-cpu-web): `utm_*`,
  `fbclid`, `gclid`, `srsltid` (Google), `igshid` y compañía se quitan antes
  de mirar la caché y de pintar (`sinRastreo`): la misma clave y la misma
  página que sin ellos. Antes cada clic desde Google, Instagram o una campaña
  era una dirección nueva, pintada desde cero.

## CPU de las Functions (plan gratis: 10 ms por petición)

Cloudflare corta la petición que pasa de 10 ms de CPU (error 1102, «Exceeded
CPU Time Limits»); la espera a la base no cuenta. Lo caro es la primera
petición de cada copia nueva de la Function («en frío»: V8 compila y estrena
el código), y con poco tráfico casi todas lo son.

- `node tools/cpu_check.mjs` (en el pre-push, unos 12 s): el CPU del
  middleware y de la página de ~47 rutas, con la base simulada de
  `tools/_web_con_datos.mjs` y sin red, en frío y en caliente; falla si una
  pasa de 8 ms en caliente o 40 en frío. `node tools/cpu_check.mjs una
  /explorar` para una; `ESCALA=10` con más datos; `PERFIL=x.cpuprofile` el
  perfil de la 1.ª visita; `CACHE=hit` una visita servida de la caché.
- Las páginas grandes se compilan al cargar el módulo, no en la primera
  petición (`compilaAlArrancar` de `functions/_lib/page.js`: la función vuelve
  en su primera línea con `ARRANQUE`). Una página nueva y grande: lo mismo.
- Los `Intl` (fechas, números, orden) se crean una vez al cargar, no en cada
  llamada.

Además, las listas que piden casi todas las páginas (ciudades, categorías,
colecciones, las «Populares» de «Busca tu municipio», el municipio de un
slug) se recuerdan unos minutos en la memoria de cada copia de la Function
(`MEMO` en `functions/_lib/page.js`; 10 min, 30 las Populares, 1 h los
municipios). Lo que el navegador pide directamente a Supabase (la búsqueda de
municipios mientras se escribe, «Tus amigos»…) no pasa por aquí.

## Buscadores: qué se indexa (desde el 2026-11-18)

Para que las fichas y los planes de Málaga salgan en Google y Bing, todo lo
de los buscadores está en `functions/_lib/seo.js` (umbrales, lo publicado por
municipio, tipos de schema.org) y lo comprueba `node tools/seo_check.mjs` (va
en el pre-push).

- **Se indexa** (canonical, hreflang es/en/x-default y JSON-LD): las fichas de
  negocio (`/b/<slug>`: su subtipo de `LocalBusiness` según la categoría
  —Restaurant, BarOrPub, BeautySalon…—, dirección postal, punto, horario,
  «€€» y la valoración si la hay), cada oferta y evento vivos (`/o/<id>`:
  `Event` u `Offer`, con migas), y las páginas de un municipio **con
  contenido**: hoy, la semana, con niños, cada categoría, «Ofertas en
  <municipio>» (`/ofertas/<m>`, `/en/deals/<m>`) y la provincia
  (`/provincia/<p>`, `/en/province/<p>`).
- **Umbrales** (`UMBRALES` en `_lib/seo.js`): un municipio necesita 3 planes
  vivos (sin +18 ni exclusivas) para que se indexen sus páginas; una categoría,
  2 en ese municipio; «Ofertas», 2 ofertas; la provincia, 5 planes y algún
  municipio indexable. Por debajo: la página se abre igual, con
  `noindex, follow`, y no sale en el sitemap. Cambiar un umbral es cambiar ese
  número y subir: páginas y sitemaps lo leen del mismo sitio.
- **No se indexa nunca**: lo terminado o en pausa, lo +18, lo de un RRPP, las
  fichas cerradas, paradas por el cobro o de revisión (`review_only`), los
  filtros y las páginas 2 en adelante, carteles, historias, widget y QR
  (`robots.txt`).
- **Sitemaps** (todos en `robots.txt`): `sitemap.xml` (estático),
  `sitemap-agenda.xml` (municipios, categorías, ofertas, provincias y
  colecciones), `sitemap-negocios.xml`, `sitemap-planes.xml` (nuevo: cada
  oferta y evento vivos), `sitemap-artistas.xml` y `sitemap-guias.xml`. Solo
  llevan lo indexable y van a la caché del borde (6 h, o 1 h el de planes).
- **La base**: `public_seo_places`, `public_sitemap_offers` y
  `public_sitemap_businesses` (migraciones 20261285900000 y 010 de la app).
  Sin ellas (prod antes del `db_push`), lo de antes con los mismos umbrales
  y sin páginas de provincia.
- **Darlo de alta en Google y Bing**: RUNBOOK de la app, §3a-quater-bis.

## Panel de administración (`/admin`)

SPA estática (`admin.html` + `admin/admin.css` + `admin/admin.js`, sin build) con
supabase-js que llama a las RPC `admin_*` del proyecto (migraciones
`20260916100000_admin.sql` y `20260922100000_admin_v2.sql` en el repo de la
app). Solo funciona para cuentas dadas de alta en `public.admin_users`; el primer
administrador se crea por SQL y los siguientes desde el propio panel
(Administradores):

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'tu@email';
```

Secciones: Resumen (KPIs, pendientes, series de 30 días), Cifras (registros, activación, retención, sitios, negocios y origen de las visitas; `admin_stats_*`, todo agregado), Negocios (ficha
completa: verificar, rechazar, editar, equipo, plan, pagos, aviso), Publicaciones
(moderación, estado, boost, canjeos), Canjeos, Usuarios (consentimientos RGPD,
suspender, premium, borrar cuenta), Reseñas y posts, Denuncias (DSA), Planes y
pagos, Avisos y push, Categorías, Configuración, Administradores, Registro de
actividad y Ayuda. Todo listado se exporta a CSV y toda acción queda en
`admin_audit_log`. La clave embebida es la *publishable* (pública); la seguridad
la ponen `is_admin()` y RLS. Los JS y el CSS de `admin/`, de `panel/` y de
`assets/cuenta/` (y unos pocos de `assets/` que solo cargan esas páginas,
`SUELTOS`) se guardan un año en el navegador (`_headers`) y no pasan por las
Functions (`_routes.json`): su `?v=` en `admin.html`, `panel.html` y
`cuenta.html` (y el `data-dic-v` de sus diccionarios) es la huella del fichero
y la pone sola `tools/versiones.py` en el pre-commit (`.githooks/pre-commit`; el
pre-push lo comprueba). No hace falta subirlo a mano; las páginas (`/admin`,
`/panel`, `/cuenta`) siguen sin caché, así que lo nuevo llega en la primera
visita tras subir.
- `python tools/build_kit.py` → kit para negocios en `assets/kit/` (guía de 1 página y cartel A4 con QR; reportlab + qrcode; fuentes Sora y Manrope en `tools/fonts/`, copiadas de la app).
- `python tools/build_brand.py` → símbolo, favicon, apple-touch-icon, icon-512 y `og.png` a partir del símbolo «Pulso» (misma geometría que `tool/brand/make_brand.py` de la app).

## Enlaces compartidos (`/o/<id>`, `/b/<id>`)

`functions/o/[id].js` y `functions/b/[id].js` (Cloudflare Pages Functions) leen
la ficha pública de Supabase (`offer_detail` / `business_profile`, clave
publishable) y devuelven la página «Abrir en Klendar» con Open Graph, Twitter
Card y JSON-LD (Offer/Event/LocalBusiness) del contenido real, para que las
vistas previas de WhatsApp, Telegram, X, etc. muestren título, texto e imagen.
Ids que no existen → 404 `noindex`. `/r/<código>` sigue en `404.html` (solo
tiene sentido dentro de la app). Prueba local: `npx wrangler@3 pages dev .`.

## La web como la app: Descubre, Explorar, Planes, Cuenta

- Las cuatro pestañas de la app (`TABS` en `functions/_lib/chrome.js`):
  arriba en el escritorio y en una barra fija abajo en el móvil. Planes y
  Cuenta viven en «Tu cuenta» (`/cuenta/planes`, `/cuenta`). Lo demás
  (agenda, cómo funciona, negocios, precios…) va en «Más».
- Descubre (`/descubre`, `/en/discover`) y Explorar (`/explorar`,
  `/en/explore`) los pinta `functions/_lib/explore.js`: una barra con
  Filtros (hoja con precio, orden, categoría, distancia…), Dónde, ¿Cuándo? y
  Tipo; en Explorar, además, buscar y Lista · Mapa · Calendario. Todo va en
  la URL y funciona sin JavaScript (`<details>` y formularios GET).
- Una sola tarjeta de publicación: `tarjeta()` en `assets/tarjeta.js`
  (formas `grande` y `fila`; plantillas de `offers.style`), con sus estilos
  y los del calendario en `assets/tarjeta.css`. La usan la web pública (vía
  `functions/_lib/tarjeta.js`, que solo la reexporta) y el panel del negocio
  en el navegador («Tus publicaciones», su calendario y la vista previa del
  formulario). En la web pública, el vídeo, la cuenta atrás y la distancia
  los pone `/assets/tarjetas.js`.
- Una sola cabecera de calendario de mes (como `MonthCalendar` en la app):
  `KL_MES` en `assets/mes-selector.js` (+ `.css`), en Explorar › Calendario
  (la pinta el servidor), «Tu cuenta» › Planes › Calendario y el panel ›
  Calendario. `‹ Mes de año ▾ (Hoy) ›`: el título abre «Cambiar de mes» (año
  y 12 meses, solo los de dentro de los límites de cada sitio), «Hoy» sale si
  no se ve hoy y deslizar con el dedo sobre la rejilla cambia de mes. Prueba:
  `node tools/calendario_mes_check.mjs` (unos 90 s).
- «Publicar este día» del panel › Calendario (como la app): un solo botón que
  abre «¿Qué quieres publicar?» (`herrCrearHtml({ dia })` en un diálogo,
  `herrPublicarDia`, panel/herramientas.js) con ese día puesto en lo que tiene
  fecha (`?dia=`) y sin lo que no la tiene. Prueba:
  `node tools/publicar_dia_check.mjs` (unos 60 s).

## URLs legales para terceros (`/legal/...`)

`functions/legal/[doc].js` redirige a la versión en el idioma del visitante
(`Accept-Language`, o `?lang=es|en` para forzarla). Son las direcciones que se
dan a Google, Apple, las tiendas o en un contrato, para no atar el documento a
un idioma:

| URL | Documento |
|---|---|
| `/legal/privacy` | Política de privacidad |
| `/legal/terms` | Términos de uso |
| `/legal/business-terms` | Condiciones para negocios |
| `/legal/cookies` | Cookies |
| `/legal/guidelines` | Normas de la comunidad |
| `/legal/legal-notice` | Aviso legal |
| `/legal/delete-account` | Eliminar cuenta |
| `/legal/support` | Soporte |

No se indexan (robots.txt las excluye): lo indexable son las páginas por idioma,
que ya llevan canonical y hreflang.

## Klendar en la tele (`/tv`)

`tv.html` + `tv/tv.css` + `tv/tv.js`, sin depender de nada más que `config.js`
y el QR (`assets/vendor/qrcode.js`), escrito para navegadores de tele algo
viejos. La tele pide un código (`tv_pair_start`), lo enseña con un QR a
`/tv/enlazar/<código>` (`functions/tv/enlazar/[code].js` → panel `#/tele`; la
app lo abre como App Link) y, cuando alguien del local lo escribe en «Poner
en la tele» (`tv_pair_claim`), recoge su llave (`tv_pair_poll`) y pide lo que
enseña cada minuto (`tv_feed`). Guarda en el navegador la llave y lo último
que enseñó (`klendar.tv.llave`, `klendar.tv.ultimo`). Migración
`20261129100001_tele` del repo de la app; diseño en
`docs/DISENOS_PUBLICACION.md` §8.
