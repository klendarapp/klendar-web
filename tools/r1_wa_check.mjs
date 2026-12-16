// A19 (R1): «Contactar» de la ficha web no ofrece WhatsApp con un fijo
// español (como `whatsappNumber` de la app). Sin navegador:
//
//   node tools/r1_wa_check.mjs
import { waNumero, toquesContacto } from '../functions/_lib/views.js';

let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
ok(waNumero('612 345 678') === '34612345678', 'móvil sin prefijo');
ok(waNumero('+34 712 345 678') === '34712345678', 'móvil con +34');
ok(waNumero('952 123 456') === '', 'fijo 9… sin WhatsApp');
ok(waNumero('+34 828 123 456') === '', 'fijo 8… sin WhatsApp');
ok(waNumero('+44 20 7946 0958') === '442079460958', 'otro país: se ofrece');
ok(waNumero(' - ') === '', 'vacío: nada');
const fijo = toquesContacto({ phone: '952 123 456' }, 'es');
ok(fijo.includes('tel:') && !fijo.includes('wa.me'), 'ficha con fijo: «Llamar» sí, WhatsApp no');
const movil = toquesContacto({ phone: '612345678' }, 'es');
ok(movil.includes('https://wa.me/34612345678'), 'ficha con móvil: WhatsApp');
console.log(fallos ? `${fallos} fallo(s)` : 'Todo ok');
process.exit(fallos ? 1 : 0);
