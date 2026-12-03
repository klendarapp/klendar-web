// /legal/<documento>: lleva a la versión en el idioma del visitante.
//
// Es la URL que se da a terceros (Google, Apple, las tiendas, contratos): una
// sola dirección, estable, que no ata el documento a un idioma. Quien navega en
// inglés acaba en /en/…; en catalán, gallego, euskera, francés, alemán o
// italiano, en el suyo si la web está encendida en ese idioma (traducción
// informativa, §4zzz-web8) y, si no, en la inglesa (fr, de, it) o la española;
// el resto, en la española, que es la que prevalece legalmente.
//
// No se indexa (robots.txt la excluye): lo que buscan los buscadores son las
// páginas de cada idioma, que ya llevan canonical y hreflang.

const DOCS = {
  privacy: ['/privacidad', '/en/privacy'],
  terms: ['/terminos', '/en/terms'],
  'business-terms': ['/negocios', '/en/business-terms'],
  cookies: ['/cookies', '/en/cookies'],
  guidelines: ['/normas', '/en/community-guidelines'],
  'legal-notice': ['/aviso-legal', '/en/legal-notice'],
  'delete-account': ['/eliminar-cuenta', '/en/delete-account'],
  support: ['/soporte', '/en/support'],
};

import { deIngles, idiomaDeCabecera, ladoPublico } from '../_lib/idioma.js';

export function onRequestGet({ request, params }) {
  const clave = String(params.doc || '').toLowerCase();
  const doc = DOCS[clave];
  if (!doc) return Response.redirect('https://klendar.app/', 302);
  // ?lang= fuerza el idioma (útil para enlazar desde la app): en, fr, de, it
  // → inglés; es, ca, gl, eu → español (o el suyo, si la página lo tiene).
  const forced = new URL(request.url).searchParams.get('lang');
  const lang = forced ? ladoPublico(forced) : idiomaDeCabecera(request.headers.get('accept-language'));
  const destino = lang === 'es' ? doc[0] : deIngles(doc[1], lang);
  return new Response(null, {
    status: 302,
    headers: {
      location: 'https://klendar.app' + destino,
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
      vary: 'accept-language',
    },
  });
}

// HEAD igual que GET (el middleware quita el cuerpo): comprobadores de enlaces
// y vigilantes de caídas preguntan con HEAD, y sin esto Cloudflare da 404.
export const onRequestHead = onRequestGet;
