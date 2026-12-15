// Revisión de casos del 3-12, prioridad Media, tandas 10 y 11 (RUNBOOK de la
// app, «Tanda 10» y «Tanda 11»), igual que la app:
//
//   A35  la puerta valida un grupo por partes con el mismo código: «Entran
//        menos» en el escáner del panel (`redemption_enter_part`, solo si la
//        base lo tiene), «Entran los que faltan: 2 de 4» al volver el resto, y
//        en «Tu cuenta» el código sigue a la vista mientras falte gente
//        (`aMedias`, `conDentro`, `vigilaParte`; migración 20261298600000).
//   A25  «Ya tengo plaza para ti»: al invitar desde una reserva de varias
//        plazas (`places_left`), casilla que manda `p_place`; el invitado ve
//        «Tiene plaza para ti» y su «Voy» la ocupa sin mandarle a reservar
//        (migración 20261298600001; sin ella, ni casilla ni aviso).
//
// Sin navegador (menos de 1 s): las funciones puras se sacan de su fichero
// y lo demás se mira en el código (que degrade sin la migración).
//
//   node tools/arreglos1_media10_check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
/** Saca `const nombre = …;` (hasta el `;` de fin de línea) de `src`. */
const constante = (src, nombre) => {
  const i = src.indexOf(`const ${nombre} =`);
  if (i < 0) return '';
  const j = src.indexOf(';\n', i);
  return src.slice(i, j + 1);
};

// ── A35, «Tu cuenta» ───────────────────────────────────────────────────────
{
  const src = lee('assets/cuenta/app.js');
  const ctx = { Date, Number };
  vm.createContext(ctx);
  vm.runInContext(`${constante(src, 'ENTRA_RESTO_MS')}\n${constante(src, 'aMedias')}\nthis.aMedias = aMedias;`, ctx);
  const aMedias = ctx.aMedias;
  ok(typeof aMedias === 'function', 'A35: «Tu cuenta» sabe si un grupo ha entrado a medias (`aMedias`)');
  const ahora = Date.parse('2026-12-12T00:00:00Z');
  const r = { status: 'validated', seats: 4, seats_in: 2, validated_at: '2026-12-11T23:00:00Z' };
  ok(aMedias(r, ahora) === true, 'A35: validado con 2 de 4 dentro: sigue en «Para usar»');
  ok(aMedias({ ...r, seats_in: null }, ahora) === false, 'A35: sin `seats_in` (todos dentro o base de antes), no');
  ok(aMedias({ ...r, status: 'pending' }, ahora) === false, 'A35: uno sin validar no es «a medias»');
  ok(aMedias(r, Date.parse('2026-12-12T11:30:00Z')) === false, 'A35: pasadas 12 h desde la primera vez, ya no');
  ok(/async function conDentro\(lista\)[\s\S]{0,900}catch \{ return lista; \}/.test(src)
    && /if \(error \|\| !data\?\.length\) return lista;/.test(src),
  'A35: sin la columna en la base, la lista tal cual (`conDentro`)');
  ok(/const lista = await conDentro\(listaBase\);/.test(src), 'A35: «Tus códigos» pregunta quién ha entrado');
  ok(/function vigilaParte\(code, alEntrarMenos\)[\s\S]{0,1600}if \(error\) \{ apaga\(\); return; \}/.test(src),
    'A35: tras validar, mira si la puerta apunta «Entran menos» (y sin la columna se apaga)');
  ok(/vigilaCanje\(code, alValidar, tabla = 'redemptions', resto = false\)/.test(src)
    && /\}, 'redemptions', tk\.seats_in != null\)\);/.test(src),
  'A35: con una parte dentro, el código espera a que entre el resto');
  ok(/id="parteDentro"/.test(src) && /tk\.seats_in == null && \(tk\.offer_kind/.test(src),
    'A35: «Han entrado 2 de 4…» y, con gente dentro, ni anular ni quitar plazas');
}

// ── A35, el escáner del panel ──────────────────────────────────────────────
{
  const src = lee('panel/panel.js');
  ok(/id="entranMenos" hidden/.test(src) && /puedeEntrarMenos\(\)\.then\(\(si\) => \{ if \(menos\.isConnected\) menos\.hidden = !si; \}\)/.test(src),
    'A35: «Entran menos» escondido hasta saber que la base lo tiene');
  ok(/function puedeEntrarMenos\(\)[\s\S]{0,400}PGRST202/.test(src), 'A35: sin la función (PGRST202), no sale');
  ok(/rpc\('redemption_enter_part', \{ p_code: codigoSuelto\(res\.code_input\), p_in: dentro \}\)/.test(src)
    && /const dentro = \(res\.seats_in \|\| 0\) \+ n;/.test(src),
  'A35: manda cuántos han entrado en total (los de antes y los de ahora)');
  ok(/\(res\.rest \?\? res\.seats \?\? 1\) >= 2/.test(src), 'A35: solo con 2 o más entrando');
  ok(/Entran los que faltan: \{n\} de \{total\}/.test(src), 'A35: al volver el resto, «Entran los que faltan: 2 de 4»');
  const en = lee('panel/i18n.js');
  for (const k of ['Entran menos', '¿Cuántos entran ahora?', 'Entran los que faltan: {n} de {total}']) {
    ok(en.includes(JSON.stringify(k)), `A35: «${k}» en inglés`);
  }
}

// ── A25, «Ya tengo plaza para ti» ─────────────────────────────────────────
{
  const inv = lee('assets/cuenta/amigos.js');
  ok(/const plazas = Math\.max\(0, Number\(social\.places_left\) \|\| 0\);/.test(inv)
    && /\$\{plazas && quedan \? `<label class="fila inv-plaza"><input type="checkbox" id="con-plaza">/.test(inv),
  'A25: la casilla sale solo con plazas que ofrecer (sin la migración, no)');
  ok(/\.\.\.\(conPlaza\?\.checked \? \{ p_place: true \} : \{\}\)/.test(inv),
    'A25: `p_place` solo si se marca (una base de antes no lo conoce)');
  ok(/const max = conPlaza\?\.checked \? Math\.min\(tope, plazas\) : tope;/.test(inv),
    'A25: con plaza, como mucho tantos amigos como plazas');
  const ficha = lee('assets/amigos.js');
  ok(/var conPlaza = invs\.some\(function \(i\) \{ return i\.place === true; \}\);/.test(ficha),
    'A25: el invitado ve «Tiene plaza para ti»');
  ok(/if \(va && conCodigo && !conPlaza\)/.test(ficha) && /if \(r && r\.place\) \{ toast\(T\.goingPlace\); return null; \}/.test(ficha),
    'A25: su «Voy» ocupa la plaza y no le manda a reservar');
  ok(/e\.clave === 'needs_code'\) \{\s*toast\(T\.placeGone\);/.test(ficha), 'A25: si la plaza ya no está, a reservar la suya');
  // El `?v=` de A25 (20261209a25) o uno posterior (Edad 18, 9-12: 20261209edad18;
  // A-150, 15-12: 20261215a150; P15, 15-12: 20261215p15).
  ok(/amigos\.js\?v=(20261209(a25|edad18)|20261215a150|20261215p15)/.test(lee('functions/_lib/public.js')), 'A25: amigos.js con `?v=` nuevo');
  const en = lee('assets/cuenta/i18n.js');
  ok(en.includes(JSON.stringify('Ya tengo plaza para ti')), 'A25: «Ya tengo plaza para ti» en inglés');
}

if (fallos) {
  console.log(`\n${fallos} fallo(s)`);
  process.exit(1);
}
console.log('\nTodo bien.');
