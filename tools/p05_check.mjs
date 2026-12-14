// P05 de la lista única de arreglos (14-12): «Reservas, códigos, lista de
// espera y la puerta», lo que toca la web (migraciones 20261299801000… de la
// app). Cada bloque dice su arreglo.
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo. Lo
// que llama a una función nueva de la base cae a lo de antes si no está (la
// web publicada va contra prod, que puede no tener aún la migración).
//
//   node tools/p05_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const enTodos = (frase, area = 'panel') => {
  const faltan = [];
  const en = area === 'panel' ? 'panel/i18n.js' : 'assets/cuenta/i18n.js';
  const dic = (l) => (area === 'panel' ? `panel/i18n/${l}.js` : `assets/cuenta/i18n/${l}.js`);
  if (!lee(en).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(dic(l)).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};
const ochoIdiomas = (frases, area = 'panel') => {
  for (const f of frases) {
    const faltan = enTodos(f, area);
    ok(`en los 8 idiomas (${area}): «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
  }
};

const panel = lee('panel/panel.js');

// ── A-17 · el código no vale después de la oferta; con reserva, sin duración ─
{
  ok('A-17. «¿Cuánto dura el código?» (no «vale», que suena a precio)',
    panel.includes('<p class="etq">¿Cuánto dura el código?</p>') && !panel.includes("I18N.t('¿Cuánto vale el código?')"));
  ok('A-17. «Hasta el final» en vez de «Sin caducidad»', !panel.includes("I18N.t('Sin caducidad')"));
  ok('A-17. con reserva no se elige la duración (fila escondida y su nota)',
    panel.includes("$('#ttlRow', v).hidden = !conCodigo || deRrpp || conReserva;")
    && panel.includes("$('#ttlReservaNota', v).hidden = !conCodigo || deRrpp || !conReserva;"));
  ok('A-17. con reserva se guarda sin duración (crear y editar)',
    panel.includes("code_ttl_minutes: val('code_ttl_minutes') && !reservas ? Number(val('code_ttl_minutes')) : null,")
    && panel.includes("code_ttl_minutes: val('code_ttl_minutes') && !(kind !== 'flash_offer' && campo('reservations_enabled').checked)"));
  ochoIdiomas(['¿Cuánto dura el código?', 'La reserva vale hasta que acaba el evento.', 'Hasta el final',
    'Desde que la persona lo consigue; como mucho, hasta que acaba la oferta.']);
}

// ── A-208 · «los códigos caducan a los pocos minutos» ya no es verdad ──────
{
  const publicas = ['index.html', 'preguntas.html', 'soporte.html', 'en.html', 'en/faq.html', 'en/support.html',
    'assets/ayuda.json', 'assets/ayuda-web.json'];
  for (const p of publicas) {
    const t = lee(p);
    ok(`A-208. ${p}: sin «pocos minutos» ni «within minutes» de los códigos`,
      !/caducan? a los pocos minutos|normalmente pocos minutos|expires? within minutes|usually a few minutes/.test(t));
  }
  ok('A-208. la Ayuda dice que nunca vale después de que acabe la oferta',
    lee('ayuda.py').includes('Nunca vale después de que acabe.'));
}

// ── A-18 · avisada de la lista de espera: «Coger mi plaza» ────────────────
// y A-149 (C53): tu puesto en la lista, no el total.
{
  const amigos = lee('assets/amigos.js');
  ok('A-18. la ficha avisada ofrece coger la plaza (y «Salir…» debajo)',
    amigos.includes('principal.textContent = T.takeSeat(hora);') && amigos.includes("salir.id = 'espera-salir';"));
  ok('A-149. la ficha dice tu puesto (position de my_waitlist_status)',
    amigos.includes('T.waitPlace(Number(espera.position))'));
  const web8 = (l) => lee(`functions/_lib/i18n/${l}.js`);
  for (const f of ['Coger mi plaza (hasta las {0})', 'Estás en la lista de espera: eres el siguiente',
    'Estás en la lista de espera: eres el {0}.º', 'Te hemos avisado de una plaza libre y te la guardamos hasta las {0}. Si no la coges, vuelves a la lista.']) {
    const faltan = IDIOMAS.filter((l) => !web8(l).includes(JSON.stringify(f)));
    ok(`en los 8 idiomas (web): «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
  }
  ochoIdiomas(['Estás en la lista de espera para {n} personas'], 'cuenta');
}

// ── A-76 · quién anuló; A-67 · «Una plaza menos» con amigos que van ────────
{
  const app = lee('assets/cuenta/app.js');
  ok('A-76. «Tus códigos» dice quién lo anuló (y «Anulado» sin el dato)',
    app.includes("r.status === 'cancelled' ? anuladoPor(r.cancelled_by)") && app.includes("})[quien] || t('Anulado');"));
  ok('A-67. «Una plaza menos» con amigos que van lo explica', app.includes("e.clave === 'friends_going'"));
  ochoIdiomas(['Lo anulaste tú', 'Lo anuló el negocio', 'Retirado por Klendar', 'El negocio dejó Klendar',
    'Un amigo va con una de tus plazas: tiene que soltarla él antes de quitarla.',
    '{n} amigos van con tus plazas: tienen que soltarlas ellos antes de quitarlas.'], 'cuenta');
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
