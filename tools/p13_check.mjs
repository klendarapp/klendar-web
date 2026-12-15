// P13 de la lista única de arreglos (15-12): «Crons, correos, copias y
// piloto», lo que toca la web (migraciones 20261299802100…2140 de la app).
//
//   A-209 La baja del resumen (/baja/<testigo>) en los 8 idiomas: pregunta con
//         GET, baja con POST (también la «baja en un clic» sin idioma), el
//         nombre del negocio cuando la base lo dice (solo ese negocio) y
//         «Deshacer». Contra una base sin la migración (prod hasta que Iván la
//         suba): lo de antes, sin «Deshacer» y sin 5xx.
//   A-181 Automático: encender un traspaso pide «Confirma que eres tú»;
//         quitar una marca o un dominio pide confirmación.
//
// Con datos de mentira, sin navegador (unos s).
//
//   node tools/p13_check.mjs
import { readFileSync } from 'node:fs';
import { webConDatos } from './_web_con_datos.mjs';
import { fetchLocal } from './_supabase_simulado.mjs';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const texto = async (r) => (await r.text()).replace(/\s+/g, ' ');

// ── Base nueva: un testigo de UN negocio ─────────────────────────────────────
let deshechos = 0;
const nueva = await webConDatos({
  puerto: 8996,
  rpc: {
    email_optout: (a) => (a.p_token === 'tok-negocio'
      ? { ok: true, kind: 'business', business: 'Bar Pepe', undo: true }
      : a.p_token === 'tok-semanal' ? { ok: true, kind: 'weekly', undo: true } : { ok: false, error: 'invalid_token' }),
    email_optout_undo: (a) => { deshechos++; return a.p_token === 'tok-negocio' ? { ok: true, kind: 'business' } : { ok: false }; },
  },
});
const PREGUNTA = {
  es: 'Darme de baja', en: 'Unsubscribe', ca: 'Donar-me de baixa', gl: 'Darme de baixa', eu: 'Harpidetza kendu',
  fr: 'Me désabonner', de: 'Abmelden', it: 'Annulla l’iscrizione',
};
for (const [lang, boton] of Object.entries(PREGUNTA)) {
  const q = lang === 'es' ? '' : `?lang=${lang}`;
  const r = await fetchLocal(`${nueva.BASE}/baja/tok-negocio${q}`);
  const t = await texto(r);
  ok(`A-209 GET ${lang}: 200, en su idioma y sin dar de baja`, r.status === 200 && t.includes(boton) && t.includes(`lang="${lang}"`), String(r.status));
  ok(`A-209 GET ${lang}: el formulario manda el idioma`, t.includes(`action="/baja/tok-negocio${q}"`));
  ok(`A-209 GET ${lang}: sin índice ni caché`, t.includes('noindex') && /no-store/.test(r.headers.get('cache-control') || ''));
}
ok('A-209: abrir el enlace no llama a email_optout', !nueva.llamadas.some((l) => l.fn === 'email_optout'));

const NEGOCIO = { es: '«Bar Pepe»', en: '“Bar Pepe”', fr: '« Bar Pepe »', de: '„Bar Pepe“' };
for (const [lang, nombre] of Object.entries(NEGOCIO)) {
  const q = lang === 'es' ? '' : `?lang=${lang}`;
  const r = await fetchLocal(`${nueva.BASE}/baja/tok-negocio${q}`, { method: 'POST' });
  const t = await texto(r);
  ok(`A-209 POST ${lang}: solo ese negocio, con su nombre`, r.status === 200 && t.includes(nombre), t.slice(0, 200));
  ok(`A-209 POST ${lang}: «Deshacer» con su idioma`, t.includes(`/baja/tok-negocio?deshacer=1${lang === 'es' ? '' : `&amp;lang=${lang}`}`));
  ok(`A-209 POST ${lang}: el resultado se anuncia`, t.includes('role="status"'));
}
{
  // La baja en un clic de Gmail u Outlook: POST sin idioma.
  const r = await fetchLocal(`${nueva.BASE}/baja/tok-semanal`, { method: 'POST' });
  const t = await texto(r);
  ok('A-209 un clic (sin idioma): español y el semanal', r.status === 200 && t.includes('No volverás a recibir el correo semanal'));
  const d = await fetchLocal(`${nueva.BASE}/baja/tok-negocio?deshacer=1&lang=it`, { method: 'POST' });
  const td = await texto(d);
  ok('A-209 «Deshacer»: vuelve a encenderlo (email_optout_undo)', d.status === 200 && deshechos === 1 && td.includes('La riceverai di nuovo'));
  const malo = await fetchLocal(`${nueva.BASE}/baja/no-existe?lang=gl`, { method: 'POST' });
  ok('A-209 testigo que no vale: su texto, sin 5xx', malo.status === 200 && (await texto(malo)).includes('Esa ligazón xa non vale'));
}
await nueva.cierra();

// ── Base vieja: email_optout sin `business` ni `undo`, sin email_optout_undo ──
const vieja = await webConDatos({
  puerto: 8998,
  rpc: { email_optout: () => ({ ok: true, kind: 'business' }) },
});
{
  const r = await fetchLocal(`${vieja.BASE}/baja/tok-viejo?lang=en`, { method: 'POST' });
  const t = await texto(r);
  ok('A-209 base vieja: todos los resúmenes de negocio, como antes', r.status === 200 && t.includes('your businesses’ weekly summary'));
  ok('A-209 base vieja: sin «Deshacer»', !t.includes('deshacer=1'));
  const d = await fetchLocal(`${vieja.BASE}/baja/tok-viejo?deshacer=1&lang=en`, { method: 'POST' });
  ok('A-209 base vieja: «Deshacer» a mano no da 5xx (lleva a Ajustes)', d.status === 200 && (await texto(d)).includes('Notification settings'));
}
await vieja.cierra();

// ── Automático (admin) ──────────────────────────────────────────────────────
const piloto = readFileSync(new URL('../admin/piloto.js', import.meta.url), 'utf8');
ok('A-181: encender claim_* pide «Confirma que eres tú»', piloto.includes("if (on && b.dataset.parte.startsWith('claim') && !await confirmaIdentidad()) return;"));
ok('A-181: «No antes del 27-11-2026» también si lo dice la base', piloto.includes("=== 'not_before'"));
ok('A-181: quitar una marca o un dominio pide confirmación', /data-quita[\s\S]{0,400}confirmDlg\(/.test(piloto));

console.log(fallos ? `\n${fallos} fallos` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
