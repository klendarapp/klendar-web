// El interruptor de precios de la web (`PRECIOS` en functions/_lib/chrome.js;
// Iván, 11-11-2026) para las pruebas: con él apagado, /precios dice «Ahora,
// gratis» y que más adelante será de pago (noindex) y ninguna página enseña
// precio, cuota, IVA, prueba de 30 días ni «gratis hasta…». Las pruebas que
// vigilan textos de precios comprueban una cosa u otra según esté, sin dejar
// de vigilar lo suyo.
import { PRECIOS } from '../functions/_lib/chrome.js';

export { PRECIOS };

/** Lo que tiene que decir /precios (o /en/pricing) con el interruptor apagado. */
export const PRECIOS_APAGADO = {
  // Desde el 24-12-2026 (Iván), como el flyer: «Ahora, gratis», sin fecha, y tú decides si sigues.
  es: [/Ahora, gratis/, /Más adelante será de pago: te avisaremos al menos 30 días antes y tú decides si sigues/],
  en: [/Free for now/, /Later on it will be paid: we'll let you know at least 30 days in advance and you decide whether to carry on/],
};

/** Lo que nunca sale con el interruptor apagado (en ninguna página). */
export const NUNCA_PRECIO = [
  /19[,.]90/, /24[,.]08/, /\+ IVA|\+ VAT/, /gratis hasta el|free until/i, /30 días con todo|30 days with everything/,
  // Ninguna fecha de fin del gratis (Iván, 22-12-2026).
  /31 de marzo|31 March/i,
];

/** Las entradas de una prueba con precios (encendido) o las de apagado. */
export const segunPrecios = (encendido, apagado) => (PRECIOS ? encendido : apagado);
