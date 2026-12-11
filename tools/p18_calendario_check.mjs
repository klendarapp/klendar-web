// P18 (A-190): el .ics de «Tus planes en tu calendario» en un sitio sensible
// y en los 8 idiomas, sin red ni navegador.
//
//   · sitio sensible (`sensitive`): «Plan en Klendar» con la hora; ni título,
//     ni negocio, ni lugar, ni GEO, ni el enlace a la publicación (aunque la
//     base, por error, mandara los datos);
//   · el mismo UID que antes: si un sitio pasa a sensible, el calendario
//     cambia la misma entrada;
//   · lo demás, como siempre;
//   · `locale` con los 8 idiomas; una base de antes (solo `lang`) sigue igual.
//
//   node tools/p18_calendario_check.mjs

import { icsDePlanes, idiomaIcs } from '../functions/_lib/calendario.js';

let ok = 0;
let mal = 0;
const check = (nombre, cond, ver) => {
  if (cond) { ok += 1; console.log(`  ok  ${nombre}`); } else { mal += 1; console.log(`  MAL ${nombre}`, ver ?? ''); }
};

const AHORA = new Date('2026-12-11T10:00:00Z');
const base = {
  kind: 'future_event', starts_at: '2026-12-12T09:00:00Z', ends_at: '2026-12-12T10:00:00Z',
  time_zone: 'Europe/Madrid', how: 'going', seats: null, code_used: false, updated_at: '2026-12-11T09:00:00Z',
};
const bar = { ...base, id: 'b0000000-0000-4000-8000-000000000001', title: 'Concierto en el bar', business: 'Bar Pepe',
  place: 'Bar Pepe', address: 'Calle Larios 1, Málaga', lat: 36.72, lng: -4.42, sensitive: false };
// Como lo manda la base nueva: sin nada que lo nombre.
const clinica = { ...base, id: 'c0000000-0000-4000-8000-000000000002', title: null, business: null,
  place: null, address: null, lat: null, lng: null, sensitive: true };
// Y por si acaso: la marca con los datos dentro (no deben salir).
const clinicaConDatos = { ...base, id: 'c0000000-0000-4000-8000-000000000003', title: 'Revisión ginecológica',
  business: 'Clínica Sol', place: 'Clínica Sol', address: 'Calle Sol 2', lat: 36.7, lng: -4.4, sensitive: true };

const desplegar = (ics) => ics.replace(/\r\n /g, '');
const evento = (ics, id) => {
  const d = desplegar(ics);
  const i = d.indexOf(`UID:plan-${id}@klendar.app`);
  return i < 0 ? '' : d.slice(d.lastIndexOf('BEGIN:VEVENT', i), d.indexOf('END:VEVENT', i));
};

const es = icsDePlanes({ lang: 'es', locale: 'es', items: [bar, clinica, clinicaConDatos] }, { ahora: AHORA });
const eBar = evento(es, bar.id);
const eCli = evento(es, clinica.id);
const eCli2 = evento(es, clinicaConDatos.id);
check('el bar, con título, lugar, GEO y enlace', eBar.includes('SUMMARY:Concierto en el bar')
  && eBar.includes('LOCATION:Bar Pepe\\, Calle Larios 1\\, Málaga') && eBar.includes('GEO:')
  && eBar.includes(`URL:https://klendar.app/o/${bar.id}`), eBar);
check('sitio sensible: «Plan en Klendar»', eCli.includes('SUMMARY:Plan en Klendar'), eCli);
check('sitio sensible: con la hora', eCli.includes('DTSTART;TZID=Europe/Madrid:20261212T100000'), eCli);
check('sitio sensible: sin lugar, GEO ni URL', !/LOCATION:|GEO:|URL:/.test(eCli), eCli);
check('sitio sensible: la descripción no enlaza a la publicación',
  eCli.includes('DESCRIPTION:Vas.\\nMíralo en Planes\\, en Klendar: https://klendar.app') && !eCli.includes('/o/'), eCli);
check('sitio sensible: el mismo UID (cambia la entrada de antes)', eCli.includes(`UID:plan-${clinica.id}@klendar.app`), eCli);
check('sitio sensible con datos por error: tampoco salen',
  eCli2.includes('SUMMARY:Plan en Klendar') && !/Clínica|Revisión|Calle Sol|LOCATION:|GEO:|URL:/.test(eCli2), eCli2);

// Los 8 idiomas.
const PLAN = { es: 'Plan en Klendar', en: 'Plan on Klendar', ca: 'Pla a Klendar', gl: 'Plan en Klendar',
  eu: 'Klendarreko plana', fr: 'Plan sur Klendar', de: 'Plan bei Klendar', it: 'Piano su Klendar' };
const VAS = { es: 'Vas.', en: 'You\'re going.', ca: 'Hi vas.', gl: 'Vas.', eu: 'Bazoaz.', fr: 'Tu y vas.',
  de: 'Du bist dabei.', it: 'Ci vai.' };
for (const [l, plan] of Object.entries(PLAN)) {
  const ics = desplegar(icsDePlanes({ lang: l === 'es' || l === 'ca' || l === 'gl' || l === 'eu' ? 'es' : 'en', locale: l,
    items: [bar, clinica] }, { ahora: AHORA }));
  check(`${l}: «${plan}» y «${VAS[l]}»`, ics.includes(`SUMMARY:${plan}`) && ics.includes(`DESCRIPTION:${VAS[l].replace(/,/g, '\\,')}`)
    && ics.includes(`PRODID:-//Klendar//Tus planes//${l.toUpperCase()}`), ics.slice(0, 400));
}
check('una base de antes (solo lang en) → inglés', idiomaIcs({ lang: 'en' }) === 'en');
check('una base de antes (solo lang es) → español', idiomaIcs({ lang: 'es' }) === 'es');
check('un idioma raro → español', idiomaIcs({ locale: 'pt' }) === 'es');
const viejo = desplegar(icsDePlanes({ lang: 'en', items: [bar] }, { ahora: AHORA }));
check('base de antes: el bar igual que siempre (inglés, /en/o/)', viejo.includes('SUMMARY:Concierto en el bar')
  && viejo.includes(`URL:https://klendar.app/en/o/${bar.id}`), viejo);

console.log(`\n${ok}/${ok + mal} comprobaciones`);
process.exit(mal ? 1 : 0);
