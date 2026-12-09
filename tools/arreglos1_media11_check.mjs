// Revisión de casos del 3-12, prioridad Media, tanda 11 (RUNBOOK de la app,
// «Tanda 11»), igual que la app:
//
//   A46  «Retirar la tarjeta» de sellos: con gente, el panel ofrece retirarla
//        (`retire_stamp_card`, solo si la base lo tiene): deja de sellar,
//        avisa y se borra sola a los 30 días. «Tu cuenta» dice hasta cuándo
//        se puede pedir el premio (migración 20261298600002).
//   A76  al publicar algo nuevo con varios locales, «¿También en tus otros
//        locales?» con una casilla por local (`otrosLocales`,
//        `publicaEnOtros`). Sin migración.
//
// Sin navegador (menos de 1 s): se mira en el código.
//
//   node tools/arreglos1_media11_check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const panel = lee('panel/panel.js');
// ── A46 ───────────────────────────────────────────────────────────────────
ok(/function puedeRetirarSellos\(\)[\s\S]{0,400}Could not find the function\|PGRST202/.test(panel),
  'A46: sin la función en la base, el panel sigue como antes');
ok(/if \(await puedeRetirarSellos\(\)\) \{[\s\S]{0,1400}rpc\('retire_stamp_card', \{ p_card: c\.id \}\)/.test(panel),
  'A46: con gente en la tarjeta, «Retirar la tarjeta»');
ok(/c\.retire_at \? `<span class="tag dim">/.test(panel), 'A46: la lista dice «Se retira el …»');
const cuenta = lee('assets/cuenta/app.js');
ok(/c\.retire_at \? `<p class="muted sello-retira">/.test(cuenta), 'A46: «Tu cuenta» dice hasta cuándo pedir el premio');

// ── A76 ───────────────────────────────────────────────────────────────────
{
  const i = panel.indexOf('const otrosLocales =');
  const src = panel.slice(i, panel.indexOf(';\n', i) + 1);
  const ctx = { BIZZES: [], BIZ: null };
  vm.createContext(ctx);
  vm.runInContext(`${src}\nthis.otrosLocales = otrosLocales;`, ctx);
  ctx.BIZ = { id: 'a' };
  ctx.BIZZES = [
    { id: 'a', name: 'Centro', role: 'owner' },
    { id: 'b', name: 'Playa', role: 'owner', is_active: true, verification_status: 'verified' },
    { id: 'c', name: 'Equipo', role: 'staff' },
    { id: 'd', name: 'Rechazado', role: 'owner', verification_status: 'rejected' },
    { id: 'e', name: 'Parado', role: 'manager', hold: 'blocked' },
    { id: 'f', name: 'Encargado', role: 'manager' },
  ];
  const ids = ctx.otrosLocales().map((b) => b.id).join(',');
  ok(ids === 'b,f', `A76: los otros locales que gestionas, activos y no rechazados ni parados (${ids})`);
}
ok(/if \(!id && !creada && data\.status === 'active' && !alas && !partido\?\.id\) \{[\s\S]{0,300}const otros = otrosLocales\(\);/.test(panel),
  'A76: solo al publicar algo nuevo (no al editar, programar ni para un partido)');
ok(/fields: otros\.map\(\(b\) => \(\{ type: 'checkbox', name: `b_\$\{b\.id\}`, label: b\.name, value: false \}\)\)/.test(panel),
  'A76: una casilla por local, sin marcar');
ok(/const copia = \{ \.\.\.data, business_id: b\.id \};\s*delete copia\.series_id;/.test(panel), 'A76: la copia va al otro local y sin la serie');
const en = lee('panel/i18n.js');
for (const k of ['¿También en tus otros locales?', 'Retirar la tarjeta', 'También publicada en: {names}']) {
  ok(en.includes(JSON.stringify(k)), `«${k}» en inglés`);
}

if (fallos) {
  console.log(`\n${fallos} fallo(s)`);
  process.exit(1);
}
console.log('\nTodo bien.');
