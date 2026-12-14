// P10 de la lista única de arreglos (14-12): «Reseñas», lo que toca la web
// (migraciones 20261299801700 y 20261299801710 de la app).
//
//   A-21  Sitio sensible: «Persona usuaria», sin foto ni «Cliente verificado»;
//         la ficha ya no lleva `data-autor` ni el enlace «Bloquear» (lo pone
//         /assets/amigos.js con la sesión, `review_viewer_marks`, y sin la
//         función, `business_reviews` + `my_blocks` como antes). La hoja de
//         reseña de «Tu cuenta» avisa de que saldrá sin nombre.
//   A-53  La foto de Google no se pide desde la web: la inicial hasta que la
//         base la copia (ficha pública y panel).
//   A-71  Cuenta de menos de 7 días: «Se publicará el …»; 10 nuevas al día.
//   A-80  «Tus reseñas» en «Tu cuenta», con `my_reviews` y, sin la función,
//         las tuyas de la tabla.
//   A-152 «Respondió a una versión anterior de la reseña» (ficha y panel).
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo.
//
//   node tools/p10_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const enTodos = (frase, area = 'assets/cuenta') => {
  const faltan = [];
  if (!lee(`${area}/i18n.js`).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(`${area}/i18n/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};
const enWeb = (frase) => IDIOMAS.filter((l) => !lee(`functions/_lib/i18n/${l}.js`).includes(JSON.stringify(frase)));

const views = lee('functions/_lib/views.js');
const amigos = lee('assets/amigos.js');
const cuenta = lee('assets/cuenta/cuenta.js');
const app = lee('assets/cuenta/app.js');
const panel = lee('panel/panel.js');

// ── A-21 · sitios sensibles y quién escribe ─────────────────────────────────
{
  const html = views.slice(views.indexOf('const resenaHtml'), views.indexOf('// «Preguntas»: una contestada'));
  ok('A-21. la reseña ya no lleva `data-autor`', !html.includes('data-autor'));
  ok('A-21. ni el enlace «Bloquear» con el id de quien escribe', !html.includes("bloquear/"));
  ok('A-21. lleva `data-resena` con su id', html.includes('data-resena="${r.id}"'));
  ok('A-21. anónima: «Persona usuaria» y sin «Cliente verificado»',
    html.includes('r.anonymous === true') && html.includes('S.personUser') && html.includes('r.verified && !anon'));
  ok('A-21. «Persona usuaria» en es/en y en los 6 diccionarios de la web',
    views.includes("personUser: 'Persona usuaria'") && views.includes("personUser: 'Anonymous user'") && !enWeb('Persona usuaria').length,
    enWeb('Persona usuaria').join(', '));
  ok('A-21. amigos.js pide `review_viewer_marks` y, sin ella, `business_reviews` + `my_blocks`',
    amigos.includes("sb.rpc('review_viewer_marks'") && amigos.includes("sb.rpc('business_reviews'") && amigos.includes("sb.rpc('my_blocks')"));
  ok('A-21. el uuid de ceros no se bloquea', amigos.includes("'00000000-0000-0000-0000-000000000000'"));
  ok('A-21. la hoja de «Tu cuenta» mira `business_is_sensitive` (sin ella, como siempre)',
    /llamar\('business_is_sensitive'[^\n]*catch\(\(\) => false\)/.test(cuenta));
  const nota = 'Es un sitio sensible: tu reseña saldrá como «Persona usuaria», sin tu nombre ni tu foto de perfil y sin «Cliente verificado». No subas fotos en las que se te reconozca.';
  ok('A-21. la nota del sitio sensible en los 8 idiomas', !enTodos(nota).length, enTodos(nota).join(', '));
  ok('A-21. el panel también dice «Persona usuaria»', panel.includes("r.anonymous ? I18N.t('Persona usuaria')")
    && !enTodos('Persona usuaria', 'panel').length, enTodos('Persona usuaria', 'panel').join(', '));
}

// ── A-53 · la foto de Google, la inicial ────────────────────────────────────
{
  ok('A-53. la ficha no pinta fotos de lh3…6.googleusercontent.com', views.includes('lh[3-6]\\.googleusercontent\\.com'));
  ok('A-53. el panel tampoco', panel.includes('lh[3-6]\\.googleusercontent\\.com'));
}

// ── A-71 · cuenta nueva y tope diario ───────────────────────────────────────
{
  const espera = 'Se publicará el {fecha}: las reseñas de cuentas nuevas esperan 7 días. Si antes canjeas algo aquí, sale en ese momento.';
  ok('A-71. al guardar, con `wait_until` y sin moderación, dice el día', cuenta.includes('res.wait_until && !res.moderation') && cuenta.includes(`t('${espera}')`));
  ok('A-71. en los 8 idiomas', !enTodos(espera).length, enTodos(espera).join(', '));
  ok('A-71. errores `review_daily_limit` y `business_closed`', cuenta.includes('review_daily_limit:') && cuenta.includes('business_closed:'));
}

// ── A-80 · «Tus reseñas» ────────────────────────────────────────────────────
{
  ok('A-80. la pantalla existe y usa `my_reviews`', cuenta.includes('RUTAS.resenas = async') && cuenta.includes("llamar('my_reviews'"));
  ok('A-80. sin la función, las tuyas de la tabla', cuenta.includes("sb.from('reviews').select('id, business_id, rating"));
  ok('A-80. una retirada no se borra ni se cambia', cuenta.includes("const borrable = r.status !== 'removed'")
    && cuenta.includes("r.status !== 'removed' && r.status !== 'team'"));
  ok('A-80. la fila en «Tu cuenta»', app.includes("href: '/cuenta/resenas'"));
  ok('A-80. el enlace de la app /my-reviews lleva ahí', cuenta.includes("r.startsWith('/my-reviews')) return '/cuenta/resenas'"));
  for (const f of ['Tus reseñas', 'Para cambiarlas o borrarlas', 'Oculta: trabajas aquí', 'Aún no has escrito ninguna reseña. Las que escribas en la ficha de un sitio saldrán aquí.']) {
    ok(`A-80. en los 8 idiomas: «${f.slice(0, 40)}»`, !enTodos(f).length, enTodos(f).join(', '));
  }
}

// ── A-152 · respuesta anterior al cambio ────────────────────────────────────
{
  const f = 'Respondió a una versión anterior de la reseña.';
  ok('A-152. ficha y panel lo dicen con `edited_after_reply`', views.includes('r.edited_after_reply') && panel.includes('r.edited_after_reply'));
  ok('A-152. en los 8 idiomas (web y panel)', !enWeb(f).length && !enTodos(f, 'panel').length, [...enWeb(f), ...enTodos(f, 'panel')].join(', '));
}

console.log(fallos ? `\n${fallos} fallo(s).` : '\nP10: todo bien.');
process.exit(fallos ? 1 : 0);
