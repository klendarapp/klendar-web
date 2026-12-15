// P15 de la lista única de arreglos (15-12): «Ayuda, web = app y limpieza»,
// lo que toca la web (migración 20261299802500_p15_limpieza de la app).
//
//   A-44  La copia de la puerta (`klendar.puerta.*`) se borra al cerrar sesión
//         y a las 18 h.
//   A-52  La pregunta de los 18 también en las páginas privadas; a las
//         personas las tapa, a los navegadores automáticos no.
//   A-116 Los textos legales y la Ayuda enlazan a la página de cada idioma
//         (traducción informativa en los 8), en «Tu cuenta», el panel y
//         assets/ayuda.json.
//   A-146 errores.js recorta los códigos personales de la dirección.
//   A-167 Precios: cada local, su suscripción (sin «más barato»).
//   A-201 Administración explica cuándo nota la app el modo mantenimiento.
//   A-211 El panel sin red: avisa al recargar o cerrar.
//   Manifiesto en los 8 idiomas (con `minimal-ui`), «¿Es tu negocio?» para el
//   equipo, C60/C71/C74/C81 y la Ayuda nueva (socios, dueño que lo deja…).
//
// Mirando el código y lo generado, sin navegador ni base (menos de 1 s). Con
// una base sin la migración (prod hasta que Iván la suba) nada cambia: la web
// no llama a nada nuevo.
//
//   node tools/p15_check.mjs
import { readFileSync, existsSync } from 'node:fs';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const hay = (f) => existsSync(new URL(`../${f}`, import.meta.url));
const NUEVOS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const OCHO = ['es', 'en', ...NUEVOS];

// ── Manifiesto en los 8 idiomas ─────────────────────────────────────────────
{
  const es = JSON.parse(lee('site.webmanifest'));
  ok('manifiesto es: minimal-ui y en español', es.display === 'minimal-ui' && es.lang === 'es');
  for (const l of ['en', ...NUEVOS]) {
    const f = `assets/manifest/${l}.webmanifest`;
    const m = hay(f) ? JSON.parse(lee(f)) : null;
    ok(`manifiesto ${l}: existe, en su idioma y con minimal-ui`, m && m.lang === l && m.display === 'minimal-ui' && m.description && m.description !== es.description);
  }
  const traduce = lee('functions/_lib/traduce.js');
  ok('las páginas piden el manifiesto de su idioma', traduce.includes('export function manifiestoHref') || traduce.includes('export const manifiestoHref'));
}

// ── A-146: los códigos personales fuera de la dirección del error ───────────
{
  const errores = lee('assets/errores.js');
  const m = errores.match(/\.replace\((\/\^\(\(\?:\\\/\[a-z\]\{2\}\)\?.+?\/), '\$1\*'\)/);
  ok('A-146 errores.js recorta las direcciones con código', !!m);
  if (m) {
    // eslint-disable-next-line no-eval
    const re = eval(m[1]);
    const corta = (p) => p.replace(re, '$1*');
    ok('A-146 /rp/<código> → /rp/*', corta('/rp/abc123') === '/rp/*');
    ok('A-146 /fr/amigo… y /en/friend/<código>', corta('/en/friend/XYZ') === '/en/friend/*');
    ok('A-146 /cartel/local/<id>', corta('/cartel/local/11111111') === '/cartel/local/*');
    ok('A-146 lo demás, igual', corta('/descubre') === '/descubre' && corta('/o/abc') === '/o/abc');
  }
}

// ── A-44: la copia de la puerta ─────────────────────────────────────────────
{
  const cab = lee('assets/cabecera-yo.js');
  ok('A-44 cerrar sesión borra klendar.puerta.*', /PREFIJOS = \[[^\]]*'klendar\.puerta\.'/.test(cab));
  const rrpp = lee('panel/rrpp.js');
  ok('A-44 la copia de la puerta caduca a las 18 h', rrpp.includes('function rrppOlvidaViejas()') && rrpp.includes("k.startsWith('klendar.puerta.')"));
}

// ── A-52: la pregunta de los 18 en las páginas privadas ─────────────────────
{
  const pub = lee('functions/_lib/public.js');
  ok('A-52 las páginas privadas llevan la pregunta', pub.includes('${puertaEdadHtml(en)}${body}'));
  ok('A-52 «Soy menor» y el texto de debajo', pub.includes("no: 'Soy menor'") && pub.includes('data-edad-texto'));
  const edad = lee('assets/edad.js');
  ok('A-52 a las personas las tapa; a los navegadores automáticos no', edad.includes('navigator.webdriver') && edad.includes("setAttribute('inert', '')") && edad.includes('function sinInert()'));
}

// ── A-211: el panel sin red ─────────────────────────────────────────────────
{
  const panel = lee('panel/panel.js');
  ok('A-211 sin red, recargar o cerrar pregunta', panel.includes('navigator.onLine === false') && panel.includes("e.preventDefault(); e.returnValue = '';"));
  ok('A-211 aviso al quedarse sin red', panel.includes("window.addEventListener('offline'"));
  ok('C81 «Ver todo» abre Publicaciones', panel.includes('href="/panel/publicaciones">${esc(bi(\'Ver todo\', \'See all\'))}'));
  ok('A-116 las condiciones para negocios, en su idioma', panel.includes("I18N.web('/negocios', '/en/business-terms')"));
  for (const f of ['panel/ayudas.js', 'panel/enlace.js', 'panel/foto.js']) {
    const s = lee(f);
    ok(`A-116 ${f}: la privacidad en su idioma`, s.includes("I18N.web('/privacidad', '/en/privacy')") && !s.includes('href="/privacidad"'));
  }
  const fid = lee('panel/fidelizar.js');
  ok('C74 el tic verde, cuando se puede mandar ahora', fid.includes('on: !!(edit && o && !prox)'));
  ok('C71 el interruptor del cupón guarda al tocarlo y vuelve si falla', fid.includes("f.elements.activo.addEventListener('change'") && fid.includes('if (!ok) caja.checked = !caja.checked;'));
}

// ── C60, «¿Es tu negocio?», A-167, A-201 ─────────────────────────────────────
{
  const enc = lee('assets/cuenta/encargos.js');
  ok('C60 sin red, los días de encargo dicen el error y dejan reintentar', enc.includes('st.diasFallo = true') && enc.includes('encargoDiasOtraVez'));
  const views = lee('functions/_lib/views.js');
  const amigos = lee('assets/amigos.js');
  ok('«¿Es tu negocio?» lo ve el equipo; solo se esconde al propietario', views.includes('data-salvo-propietario') && amigos.includes("if (yo.role === 'owner') document.querySelectorAll('[data-salvo-propietario]')"));
  const precios = lee('build_pages.py');
  ok('A-167 cada local, su suscripción', precios.includes('Cada local tiene su propia suscripción') && precios.includes('Each venue has its own subscription'));
  const admin = lee('admin/admin.js');
  ok('A-201 mantenimiento: ya no dice «al momento»', admin.includes('they can still see their saved codes') && !/mantenimiento[^\n]{0,200}al momento/.test(admin));
}

// ── A-116: «Tu cuenta» y la Ayuda, en su idioma ─────────────────────────────
{
  const app = lee('assets/cuenta/app.js');
  ok('A-116 «Tu cuenta»: la línea de la traducción informativa', app.includes("'Los textos legales en otros idiomas son una traducción informativa: si hay diferencias, vale la versión en español.'"));
  for (const l of NUEVOS) {
    ok(`A-116 «Tu cuenta» ${l}: traducida`, lee(`assets/cuenta/i18n/${l}.js`).includes('"Los textos legales en otros idiomas son una traducción informativa'));
  }
  const ayuda = JSON.parse(lee('assets/ayuda.json'));
  const enlaces = (l) => JSON.stringify(ayuda[l]).match(/https:\/\/klendar\.app\/[^"]+/g) || [];
  const LEGAL_ES = /klendar\.app\/(privacidad|terminos|normas|negocios|eliminar-cuenta|agenda)(?=[#"]|$)/;
  const LEGAL_EN = /klendar\.app\/en\//;
  for (const l of NUEVOS) {
    const malos = enlaces(l).filter((u) => LEGAL_ES.test(u) || LEGAL_EN.test(u));
    ok(`A-116 assets/ayuda.json ${l}: los enlaces van a su idioma`, malos.length === 0, malos.slice(0, 3).join(' '));
  }
  ok('A-116 fr: la privacidad en /fr/confidentialite', enlaces('fr').some((u) => u.startsWith('https://klendar.app/fr/confidentialite')));
  ok('A-116 la agenda en catalán, /ca/agenda (no /agenda ni la portada)', enlaces('ca').every((u) => !/klendar\.app\/agenda$/.test(u)) && !enlaces('fr').includes('https://klendar.app/fr'));
}

// ── La Ayuda nueva, en los 8 idiomas (app y web) ────────────────────────────
{
  const ayuda = JSON.parse(lee('assets/ayuda.json'));
  const web = JSON.parse(lee('assets/ayuda-web.json'));
  const NUEVAS = {
    ti: ['precio-del-codigo', 'encargos', 'encargo-anular', 'lista-de-espera', 'varias-plazas', 'resenas', 'amigos', 'favoritos', 'avisame-si', 'widgets', 'sancion', 'edad-18', 'idioma', 'huella', 'terminos-actualizados'],
    negocios: ['socios', 'dueno-lo-deja'],
  };
  for (const l of OCHO) {
    for (const [para, ids] of Object.entries(NUEVAS)) {
      const app = new Set((ayuda[l]?.[para] || []).map((e) => e.id));
      const w = new Set((web[l]?.[para] || []).map((e) => e.id));
      const faltan = ids.filter((id) => !app.has(id) || !w.has(id));
      ok(`Ayuda ${l}/${para}: las preguntas nuevas`, faltan.length === 0, faltan.join(', '));
    }
  }
  const socios = (l) => (ayuda[l].negocios.find((e) => e.id === 'socios')?.a || []).map((x) => x.t).join('');
  ok('Ayuda «socios»: un propietario, los demás encargados', /un solo propietario/.test(socios('es')) && /encargados/.test(socios('es')));
  const deja = (ayuda.es.negocios.find((e) => e.id === 'dueno-lo-deja')?.a || []).map((x) => x.t).join('');
  ok('Ayuda «si el dueño lo deja»: traspaso con 14 días e Invitaciones', deja.includes('14 días') && deja.includes('Invitaciones'));
  // Lo apagado no se presenta como disponible. «Ya tengo entrada» sale desde que se publican sus textos
  // (ENTRADA_DESDE de ayuda.py: textos del 15-12, external_tickets encendido; RUNBOOK §4zzz-textos3).
  const todo = JSON.stringify(ayuda.es);
  const entradaPublicada = /^ENTRADA_DESDE = '\d{4}-\d{2}-\d{2}'/m.test(lee('ayuda.py'));
  ok('Ayuda: sin «Ya tengo entrada» (hasta publicar sus textos) ni preguntas de salud al reservar',
    (entradaPublicada || !/«Ya tengo entrada»/.test(todo)) && !/preguntas de salud/.test(todo));
}

console.log(fallos ? `\n${fallos} fallos` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
