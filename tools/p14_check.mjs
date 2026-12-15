// P14 de la lista única de arreglos (15-12): «Negocio: publicar, cifras,
// encargos y avisos», lo que toca la web (migraciones 20261299802300…2340 de
// la app).
//
//   A-189 La página de un artista: sin fechas, `noindex`; con fechas, se
//         indexa; «Denunciar esta página» lleva al formulario de «Tu cuenta»
//         con el artista escrito; en fr/de/it enlaza a su idioma, no a /en/a/.
//   El resto, mirando el código: lo que pinta la web con una base sin las
//   migraciones (prod hasta que Iván las suba) sigue como antes.
//
// Con datos de mentira, sin navegador (unos s).
//
//   node tools/p14_check.mjs
import { readFileSync } from 'node:fs';
import { webConDatos } from './_web_con_datos.mjs';
import { fetchLocal } from './_supabase_simulado.mjs';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const texto = async (r) => (await r.text()).replace(/\s+/g, ' ');
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// ── A-189: la página de un artista ──────────────────────────────────────────
const ARTISTA = (slug, fechas) => ({
  id: '11111111-1111-4111-8111-111111111111', slug, name: 'DJ Nano', bio: '', links: {},
  dates: fechas ? [{
    offer_id: '22222222-2222-4222-8222-222222222222', title: 'Sesión', starts_at: '2030-01-10T22:00:00Z',
    time_zone: 'Europe/Madrid', venue_name: 'Sala Sol', business_name: 'Sala Sol', city: 'Málaga',
  }] : [],
});
const web = await webConDatos({
  puerto: 9012,
  rpc: { artist_page: (a) => (a.p_slug === 'con-fechas' ? ARTISTA('con-fechas', true) : a.p_slug === 'sin-fechas' ? ARTISTA('sin-fechas', false) : null) },
});
{
  const sin = await fetchLocal(`${web.BASE}/a/sin-fechas`);
  const ts = await texto(sin);
  ok('A-189 sin fechas: 200 con noindex', sin.status === 200 && ts.includes('name="robots" content="noindex"'), String(sin.status));
  ok('A-189 «Denunciar esta página» con el artista escrito', ts.includes('Denunciar esta página') && ts.includes('/cuenta/denunciar?detalle=Artista%3A%20DJ%20Nano'));
  const con = await fetchLocal(`${web.BASE}/a/con-fechas`);
  const tc = await texto(con);
  ok('A-189 con fechas: se indexa', con.status === 200 && !tc.includes('content="noindex"'), String(con.status));
  for (const [lang, boton] of [['fr', 'Signaler cette page'], ['de', 'Diese Seite melden'], ['it', 'Segnala questa pagina']]) {
    const r = await fetchLocal(`${web.BASE}/${lang}/a/con-fechas`);
    const t = await texto(r);
    ok(`A-189 ${lang}: en su idioma y sin enlaces a /en/a/`, r.status === 200 && t.includes(boton) && !t.includes('href="/en/a/'), String(r.status));
  }
}
await web.cierra();

// ── Lo que pinta la web con una base sin las migraciones ────────────────────
const encargos = lee('assets/cuenta/encargos.js');
ok('A-151 «No recogido» solo si la base manda `missed`', encargos.includes("if (s.missed) return EN ? 'Not picked up' : t('No recogido');"));
ok('A-151 los 60 días que deja la base', encargos.includes('st.days.slice(0, 60)'));
ok('A-151 errores con su texto', ['too_many_lines', 'rate_limited', 'note_too_long', 'bad_quantity'].every((e) => encargos.includes(`  ${e}: '`)));
ok('A-70 «sin gluten» en la nota: solo quita lo que la base marca con n: false', encargos.includes('.filter((x) => x && x.n !== false)'));
const cuenta = lee('assets/cuenta/cuenta.js');
ok('A-91 los avisos del negocio solo si la base los da', cuenta.includes("const tieneAviso = (k) => k in prefs && prefs[k] != null;"));
ok('A-91 «Encargos» solo se guarda si se ha tocado (si no, según el papel)', cuenta.includes('el.bizEncargos.dataset.tocado ? { notify_preorders'));
const panel = lee('panel/panel.js');
ok('A-92 «Hoy no abro» hasta las 6:00', panel.includes('partesNegocio(new Date()).h < 6 ? 0 : 1, 6)'));
ok('A-92 frente a la zona solo con zone_avg y 3 o más', panel.includes('bench.zone_avg && bench.zone_compared_with >= 3'));
ok('A-92 encargos en lo traído solo si la base los da', panel.includes('const enc = t.preorders || {};'));
ok('A-72 mensaje programado', panel.includes("r.status === 'scheduled'") && panel.includes("scheduled: ['warn', 'Programado para las 10:00']"));
ok('A-160 el ticket de otro, con su texto', panel.includes("not_your_validation: 'Solo puedes corregir el ticket"));
ok('A-156 errores al publicar con su texto', ['entity_pending', 'series_not_found', 'series_ended'].every((e) => panel.includes(`  ${e}: '`)));
ok('A-93 reglas en pausa por fallos', lee('panel/series.js').includes('r.paused_by_failure'));
ok('A-91 «N encargos por aceptar» en «Por contestar»', lee('panel/herramientas.js').includes("Number(o?.preorders?.pending) > 0 ? ['/panel/encargos'"));
ok('A-156 Rellenar desde foto: «no se lee» y «falta tu permiso»', lee('panel/foto.js').includes('MENSAJES.unreadable =') && !lee('panel/foto.js').includes('MENSAJES.no_consent = MENSAJES.off'));
const listo = lee('panel/listo.js');
ok('A-166 C58 «Terminar por hoy» y «Apagar» con textos distintos', listo.includes('Mañana vuelve a funcionar solo.') && listo.includes('hasta que lo vuelvas a encender.'));
const negocio = lee('panel/negocio.js');
ok('A-166 C99 el buscador sin «quiero» y con plurales', negocio.includes('NEG_RELLENO') && negocio.includes('negFormas('));
const admin = lee('admin/artistas.js');
ok('A-189 admin: «Por revisar» con vuelta si la base no lo tiene', admin.includes("rpc('admin_artist_links'") && admin.includes('if (!faltaFirma(e)) throw e;'));
ok('A-189 admin: rechazar pide motivo', admin.includes("required: true }], submit: I18N.t('Rechazar')"));

console.log(fallos ? `\n${fallos} fallos` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
