// «Para ir» (migración 20261293100000 de la app; RUNBOOK §4zzz-parair). Sin
// navegador: las Functions de verdad contra el Supabase falso
// (tools/_web_con_datos.mjs), y los ayudantes de assets/marcas.js.
//
//  1. Sin la migración (prod hoy: `music_style_slugs` no existe), ¿Qué? no
//     enseña «Música», `?musica=pop` no filtra nada (si no, no saldría nada)
//     y la ficha y la del negocio salen como siempre, sin «Para ir».
//  2. Con ella: «Música» en ¿Qué? (Planes y Sitios, también en inglés), una
//     casilla por estilo en el orden de la app; `?musica=rock&musica=pop` (o
//     con comas) manda `music_pop` y `music_rock` a la base (Planes en los
//     `traits`, Sitios en `p_traits`), los enlaces en orden fijo y ¿Qué? dice
//     «Pop, Rock»; «Quitar» la quita.
//  3. La ficha de la publicación y la del negocio con «Para ir» (vestimenta,
//     «No se permite…», música, edad mínima con su nota, otros requisitos con
//     «Traducir»).
//  4. Los ayudantes: líneas en minúscula salvo en alemán, la edad (18 con su
//     nota de Klendar; 16, 21 y 25, la del local), el resumen del formulario.
//
//   node tools/para_ir_check.mjs
import { createRequire } from 'node:module';
import { DATOS, NEGOCIOS, webConDatos } from './_web_con_datos.mjs';

const KM = createRequire(import.meta.url)('../assets/marcas.js');
let fallos = 0;
const ok = (c, m, extra = '') => { if (c) console.log(`ok: ${m}`); else { fallos += 1; console.log(`FALLO: ${m} ${extra}`); } };
const casillas = (h, nombre) => [...h.matchAll(new RegExp(`<input type="checkbox" name="${nombre}" value="([^"]*)"[^>]*?( checked)?>`, 'g'))].map((m) => [m[1], Boolean(m[2])]);

const oferta = DATOS.PLANES.find((o) => o.kind === 'flash_offer' && !o.adults_only);
const negocio = NEGOCIOS[0];
const PARA_IR = {
  solo: false, charity: false, kid_ages: [], card_requirements: [], listen_url: null,
  dress: 'themed', dress_theme: 'Años 80', dress_banned: ['caps', 'flip_flops'], music: ['rock', 'pop'], min_age: 21, entry_notes: 'Trae el DNI',
};

// ── 4. Los ayudantes ──────────────────────────────────────────────────────
{
  const es = KM.paraIrLineas(PARA_IR, 'es').map((l) => l.texto);
  ok(JSON.stringify(es) === JSON.stringify(['Vestimenta: temática (Años 80)', 'No se permite: chanclas, gorras', 'Música: Pop, Rock', 'Edad mínima: 21 años', 'Trae el DNI']),
    'líneas en español, en su orden y la lista en minúscula', JSON.stringify(es));
  // Edad 18 (Iván, 9-12-2026): 18 es lo mismo que ninguna (todas las
  // cuentas son de mayores): sin línea de edad.
  const en = KM.paraIrLineas({ ...PARA_IR, dress: 'elegant', min_age: 18 }, 'en');
  ok(en[0].texto === 'Dress code: Smart' && !en.some((l) => l.id === 'age'), 'inglés, y con 18 sin línea de edad', JSON.stringify(en));
  const en25 = KM.paraIrLineas({ ...PARA_IR, dress: 'elegant', min_age: 25 }, 'en');
  ok(en25[3].texto === 'Minimum age: 25' && en25[3].nota === 'The venue checks it, not Klendar. Bring ID.', 'inglés con 25: lo comprueba el local', JSON.stringify(en25));
  ok(KM.paraIrLineas(PARA_IR, 'es')[3].nota === 'Lo comprueba el local, no Klendar. Lleva el DNI.', '21: lo comprueba el local');
  globalThis.KL_TABLA = (t) => t;
  ok(KM.paraIrLineas({ dress_banned: ['caps'], music: [], dress: null, min_age: null }, 'de')[0].texto === 'No se permite: Gorras', 'en alemán la lista no va en minúscula');
  delete globalThis.KL_TABLA;
  ok(KM.paraIrLineas({ solo: true, card_requirements: [] }, 'es').length === 0 && KM.paraIrHtml(null, 'es') === '', 'sin las claves nuevas (sin la migración), nada');
  ok(KM.paraIrLineas({ music: [], dress: null, dress_banned: [], min_age: null, entry_notes: null }, 'es').length === 0, 'con todo vacío, nada');
  ok(KM.paraIrResumen({ dress: 'elegant', music: ['rock', 'pop', 'jazz'], age: 21 }, 'es') === 'Elegante · Pop +2 · +21', 'resumen del bloque', KM.paraIrResumen({ dress: 'elegant', music: ['rock', 'pop', 'jazz'], age: 21 }, 'es'));
  ok(KM.paraIrResumen({ dress: 'smart', music: [], age: 25 }, 'en') === 'Smart casual · 25+', 'resumen en inglés');
  // Edad 18: el +18 de antes (`adults_only`) ya no cuenta, ni 18 o menos.
  ok(KM.edadDe(true, null) === null && KM.edadDe(true, 21) === 21 && KM.edadDe(false, 16) === null && KM.edadDe(false, 18) === null
    && KM.edadDe(false, 30) === 30 && KM.edadDe(false, null) === null, 'la edad: solo más de 18 (+21, +25, «Otra»)');
  // La etiqueta común (la misma que `MinAge.label` en la app): sin «+18» ni
  // «+16»; con 21, 25 u «Otra» la de verdad.
  const et = (a, m, l = 'es') => KM.etiquetaEdad(a, m, l);
  ok(et(true, null) === '' && et(true, 21) === '+21' && et(true, 25) === '+25' && et(false, 16) === '' && et(false, 18) === '' && et(false, 30) === '+30' && et(false, null) === '',
    'la etiqueta de edad común', JSON.stringify([et(true, null), et(true, 21), et(false, 16), et(false, 18), et(false, 30), et(false, null)]));
  ok(et(true, 21, 'en') === '21+' && KM.etiquetaEdadA11y(true, 25, 'es') === '25 años o más', 'en inglés «21+» y lo que lee el lector');
  ok(KM.edadMayor(18, 21) === 21 && KM.edadMayor(null, 16) === 16 && KM.edadMayor(null, null) === null, 'la mayor entre la publicación y el local');
  ok(KM.t('es').ageBring(21) === 'Lleva el DNI: +21' && KM.t('en').ageBring(25) === 'Bring ID: 25+', '«Tu código»: «Lleva el DNI: +21»');
  ok(JSON.stringify(KM.musicas(['music_rock', 'house', 'nada', 'live'])) === JSON.stringify(['live', 'rock', 'house']), 'la música, en el orden de la app');
  ok(KM.esMarca('music_pop') && KM.nombreFiltro('music_latin', 'es') === 'Latina y salsa', 'la música es una marca del filtro');
}

async function conWeb(rpc, fn) {
  const web = await webConDatos({ puerto: Number(process.env.PORT || 8961), rpc });
  const ultima = (f) => [...web.llamadas].reverse().find((l) => l.fn === f)?.args;
  const pagina = async (ruta) => {
    web.llamadas.length = 0;
    const r = await fetch(`${web.BASE}${ruta}`);
    return { r, h: await r.text() };
  };
  try { await fn({ pagina, ultima }); } finally { await web.cierra(); }
}

// ── 1. Sin la migración ───────────────────────────────────────────────────
await conWeb({}, async ({ pagina, ultima }) => {
  const { r, h } = await pagina('/explorar?vista=lista&musica=pop');
  ok(r.status === 200 && casillas(h, 'musica').length === 0, 'sin la migración, ¿Qué? no enseña «Música»');
  const t = ultima('public_explore')?.p_filters?.traits || [];
  ok(!t.some((x) => x.startsWith('music_')), 'sin la migración, ?musica= no filtra', JSON.stringify(t));
  ok(!/musica=pop/.test(h), 'y no se queda en los enlaces');
  const s = await pagina('/explorar?que=sitios&musica=jazz');
  ok(!(ultima('public_places')?.p_traits || []).some((x) => String(x).startsWith('music_')), 'sin la migración, Sitios tampoco');
  const f = await pagina(`/o/${oferta.id}`);
  ok(f.r.status === 200 && !/id="para-ir"/.test(f.h), 'sin la migración, la ficha sin «Para ir»');
  const b = await pagina(`/b/${negocio.slug}`);
  ok(b.r.status === 200 && !/id="para-ir"/.test(b.h), 'sin la migración, la ficha del negocio sin «Para ir»');
  void s;
});

// ── 2 y 3. Con la migración ───────────────────────────────────────────────
await conWeb({
  music_style_slugs: () => KM.MUSICA,
  offer_marks: (a) => (a.p_offer === oferta.id ? PARA_IR : {}),
  business_para_ir: (a) => (a.p_business === negocio.id ? { dress: 'smart', dress_theme: null, dress_banned: ['sportswear'], music: ['techno'], min_age: 18, entry_notes: null } : null),
}, async ({ pagina, ultima }) => {
  let { r, h } = await pagina('/explorar?vista=lista');
  ok(r.status === 200 && JSON.stringify(casillas(h, 'musica').map(([v]) => v)) === JSON.stringify(KM.MUSICA), 'Explorar › ¿Qué?: una casilla por estilo, en su orden', JSON.stringify(casillas(h, 'musica')));
  ok(/<legend>Música<\/legend>/.test(h) && h.includes(KM.t('es').musicHint), '«Música» con su nota');

  ({ r, h } = await pagina('/explorar?vista=lista&musica=rock&musica=pop'));
  const t = ultima('public_explore')?.p_filters?.traits || [];
  ok(t.includes('music_pop') && t.includes('music_rock'), 'la base recibe music_pop y music_rock', JSON.stringify(t));
  ok(JSON.stringify(casillas(h, 'musica').filter(([, on]) => on).map(([v]) => v)) === JSON.stringify(['pop', 'rock']), 'las dos marcadas');
  const enlaces = [...h.matchAll(/href="([^"]*explorar\?[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
  ok(enlaces.some((u) => /musica=pop&musica=rock/.test(u)) && !enlaces.some((u) => /musica=rock&musica=pop/.test(u)), 'en la dirección, en orden fijo');
  ok(/aria-label="Qué: [^"]*Pop, Rock/.test(h), '¿Qué? dice «Pop, Rock»');
  ok(enlaces.some((u) => !/musica=/.test(u) && /vista=lista/.test(u)), '«Quitar» deja la página sin música');
  ok(/public/.test(r.headers.get('cache-control') || '') || r.headers.get('x-klendar-borde'), 'con música sigue en la caché');

  ({ h } = await pagina('/explorar?vista=lista&musica=pop,jazz,nada'));
  ok(JSON.stringify(casillas(h, 'musica').filter(([, on]) => on).map(([v]) => v)) === JSON.stringify(['pop', 'jazz']), 'con comas también, y lo que no es un estilo no cuenta');

  ({ h } = await pagina('/descubre?musica=house'));
  ok((ultima('public_explore')?.p_filters?.traits || []).includes('music_house') && casillas(h, 'musica').some(([v, on]) => v === 'house' && on), 'Descubre también');

  ({ h } = await pagina('/explorar?que=sitios&musica=jazz'));
  ok((ultima('public_places')?.p_traits || []).includes('music_jazz'), 'Sitios: la base recibe music_jazz', JSON.stringify(ultima('public_places')?.p_traits));
  ok(casillas(h, 'musica').some(([v, on]) => v === 'jazz' && on), 'Sitios: ¿Qué? con «Música»');

  ({ h } = await pagina('/en/explore?view=list&music=latin'));
  ok((ultima('public_explore')?.p_filters?.traits || []).includes('music_latin') && /<legend>Music<\/legend>/.test(h) && h.includes('Latin and salsa'), 'en inglés, `music=latin`');

  // La ficha.
  ({ r, h } = await pagina(`/o/${oferta.id}`));
  ok(r.status === 200 && /<h2 id="para-ir">Para ir<\/h2>/.test(h), 'la ficha con «Para ir»');
  for (const txt of ['Vestimenta: temática (Años 80)', 'No se permite: chanclas, gorras', 'Música: Pop, Rock', 'Edad mínima: 21 años', 'Lo comprueba el local, no Klendar. Lleva el DNI.']) {
    ok(h.includes(txt), `ficha: «${txt}»`);
  }
  ok(new RegExp(`data-tr="offer:${oferta.id}:entry_notes">Trae el DNI<`).test(h), 'los otros requisitos, con «Traducir»');
  ok(/<span class="badge" data-edad[^>]*>\+21<\/span>/.test(h) && !/>\+18<\/span>/.test(h), 'la ficha dice «+21», no «+18»');
  ({ h } = await pagina(`/en/o/${oferta.id}`));
  ok(h.includes('Before you go') && h.includes('Minimum age: 21') && h.includes('Not allowed: flip-flops, caps'), 'la ficha en inglés');
  ({ r, h } = await pagina(`/b/${negocio.slug}`));
  ok(r.status === 200 && /<h2 id="para-ir">Para ir<\/h2>/.test(h) && h.includes('Vestimenta: Arreglado') && h.includes('Música: Techno y electrónica')
    && !h.includes('Edad mínima: 18 años') && !h.includes('Klendar lo comprueba con tu fecha de nacimiento.'), 'la ficha del negocio con lo de siempre del local (con 18, sin edad: Edad 18)');
});

console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
