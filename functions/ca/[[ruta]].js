import { rutaIdioma } from '../_lib/rutas_idioma.js';

// Las páginas al vuelo en /ca/… (las mismas direcciones que /en/…): la tabla
// está en _lib/rutas_idioma.js. Con el idioma apagado (_lib/idioma.js,
// IDIOMAS_PUBLICOS), lo de siempre: la 404 normal.

export const onRequestGet = (ctx) => rutaIdioma(ctx, 'ca');

// HEAD igual que GET (el middleware quita el cuerpo).
export const onRequestHead = onRequestGet;
