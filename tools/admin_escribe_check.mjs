// Las acciones del admin terminan y dicen cómo han ido aunque se cambie de
// pantalla mientras van (revisión de uso 2, 26-12). `ESCRIBE` (admin/admin.js)
// es la lista de las RPC que escriben; las que faltaban (sancionar, dar de
// baja, el piloto, los interruptores de la IA…) se cortaban en silencio: ni el
// «Hecho» ni el error se veían, y «Festivos» decía que no se había confirmado
// lo que sí. Una RPC nueva que no esté ni en `ESCRIBE` ni en `LEE` falla aquí.
//
//   node tools/admin_escribe_check.mjs               solo la lista (sin navegador)
//   PW=<ruta a playwright> node tools/admin_escribe_check.mjs   y en el navegador
import { readFileSync, readdirSync } from 'node:fs';

const js = readdirSync('admin').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`admin/${f}`, 'utf8')).join('\n');
const ESCRIBE = new RegExp(js.match(/const ESCRIBE = \/(.*)\/;/)[1]);
// Las que solo leen: lo que enseña cada pantalla.
const LEE = /^admin_(admins|ai_help_overview|ai_reports|alerts|artist_(duplicates|links)|artists|assistant_overview|attention|audit|badges|billing|broadcasts?(_(leagues|suggestions|teams|list))?|business_(billing|changes|claims|closed_reports|detail|duplicates|holds|messages|questions|termination|terms|tools|transfer)|businesses_page|categories|category_sensitive_impact|cities|city_(detail|impact|waitlist)|collection_items|collections|config|content_queue|duplicate_alerts|email|entity_applications|feedback|follow_items|giveaway_entries|giveaways|group_menus?|group_stats|guide_places|guides|health_questions|holiday_(alert|place)|holidays|inactive_(accounts|notice)|inbox_extra|klendar_cities|kpis|launch_free_provinces|link_fill_overview|media_queue|mfa_status|no_show_reviews|notice_mails|offensive_(list|test)|offer_detail|offers_page|payments|pending_now|photo_fill_overview|piloto_(list|overview|actions)|plans|posts|pulso|push_queue|rate_limits|redemptions|report_(groups?|takedowns)|sleeping_businesses|stats_\w+|subscription_cancellations|subscriptions|suspension_pauses|task_health|text_reviews|translation_usage|user_(detail|email_status|sanctions)|users|venue_request_(detail|matches)|venue_requests|web_errors|weekly_kpis|reviews)$/;

let bien = 0; let mal = 0;
const ok = (c, m, extra = '') => { if (c) bien += 1; else { mal += 1; console.log('FALLO:', m, extra); } };
const llamadas = [...new Set([...js.matchAll(/\b(?:rpc|rpc[A-Z]\w*|conEsperado|enPartes)\(\s*'(admin_\w+)'/g)].map((m) => m[1]))].sort();
for (const fn of llamadas) ok(ESCRIBE.test(fn) !== LEE.test(fn), `${fn}: o escribe (ESCRIBE, admin/admin.js) o solo lee (LEE, aquí)`);

if (process.env.PW) {
  const { adminDe, playwright } = await import('./_supabase_simulado.mjs');
  const { webConDatos } = await import('./_web_con_datos.mjs');
  const { conSesionAdmin } = await import('./_admin_simulado.mjs');
  const web = await webConDatos({ puerto: Number(process.env.PORT || 9486) });
  const nav = await playwright().chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
  await web.conDatos(ctx);
  await conSesionAdmin(ctx, { extra: { admin_confirm_holidays: { ok: true, confirmed: 3 } } });
  const p = await ctx.newPage();
  // Se cambia de pantalla con la confirmación en camino.
  await ctx.route('**/rpc/admin_confirm_holidays', async (r) => { await new Promise((s) => { setTimeout(s, 700); }); return r.fallback(); });
  await p.goto(`${adminDe(web.BASE)}/festivos`); await p.waitForSelector('#view h1');
  const dicho = await p.evaluate(async () => {
    const q = festConfirmar(['x']); go('/usuarios'); await q; // eslint-disable-line no-undef
    return [...document.querySelectorAll('[role="status"], [role="alert"], .toast, #toast')].map((x) => x.textContent.trim()).filter(Boolean).join(' | ');
  });
  ok(/Confirmados: 3/.test(dicho) && !/No se han podido/.test(dicho), 'cambiar de pantalla mientras se confirman festivos: dice que se han confirmado', `«${dicho}»`);
  await nav.close();
  await web.cierra?.();
}
console.log(mal ? `escrituras del admin: ${bien} bien, ${mal} FALLOS` : `escrituras del admin: ${bien} bien`);
process.exit(mal ? 1 : 0);
