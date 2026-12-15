import { configure, esc, html, rpc } from '../_lib/page.js';
import { guard, publicPage } from '../_lib/public.js';
import { normal, portada } from '../_lib/idioma.js';

// Darse de baja del correo semanal (o del resumen semanal de un negocio, o
// del correo de encargos por aceptar: R1 · A-91), sin
// entrar a la cuenta ni buscar nada. El enlace lleva un testigo que solo sirve
// para esto.
//
// Abrir el enlace (GET) solo pregunta: los antivirus y los correos que abren
// los enlaces por su cuenta daban de baja a gente sin que pulsara nada. La baja
// se hace con POST: el botón de esta página o la «baja en un clic» de Gmail y
// Outlook (cabecera List-Unsubscribe-Post, RFC 8058).
//
// P13 · A-209: en los 8 idiomas (`?lang=` del correo; sin él, español). Los
// testigos nuevos del resumen de negocios son de UN negocio: la baja solo
// apaga ese (la base devuelve su nombre) y se puede deshacer aquí mismo
// (`email_optout_undo`). Contra una base sin la migración 20261299802110
// (prod antes de subirla), lo de antes: apaga todos y deshacer lleva a Ajustes.
//
// Una pregunta y una confirmación sueltas: centradas (`.vacio`). El resultado
// se anuncia (role="status") a quien usa lector de pantalla.

const IDIOMAS = ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'];

const T = {
  es: {
    title: 'Darse de baja', body: 'Dejarás de recibir este correo. Se puede volver a encender en Ajustes de notificaciones.',
    go: 'Darme de baja', no: 'Seguir recibiéndolo',
    done: 'Listo', weekly: 'No volverás a recibir el correo semanal.',
    biz: (n) => `No volverás a recibir el resumen semanal de «${n}». Los de tus otros negocios siguen llegando.`,
    bizAll: 'No volverás a recibir el resumen semanal de tus negocios.',
    enc: 'No volverás a recibir correos de encargos por aceptar. Siguen llegando en la app y en el panel.',
    back: 'Si te arrepientes, se vuelve a encender en Ajustes de notificaciones, en la app o en la web.',
    undo: 'Deshacer', undone: 'Lo volverás a recibir', undoneBody: 'Hemos vuelto a encender este correo.',
    bad: 'Ese enlace ya no vale', badBody: 'A lo mejor ya se usó. También puedes apagarlo en Ajustes de notificaciones, en la app o en la web.',
    home: 'Ir a Klendar',
  },
  en: {
    title: 'Unsubscribe', body: 'You will stop getting this email. You can switch it back on in Notification settings.',
    go: 'Unsubscribe', no: 'Keep getting it',
    done: 'Done', weekly: 'You won’t get the weekly email any more.',
    biz: (n) => `You won’t get the weekly summary for “${n}” any more. The ones for your other businesses keep coming.`,
    bizAll: 'You won’t get your businesses’ weekly summary any more.',
    enc: 'You won’t get emails about pre-orders to accept any more. They still show in the app and the dashboard.',
    back: 'If you change your mind, you can turn it back on in Notification settings, in the app or on the website.',
    undo: 'Undo', undone: 'You’ll get it again', undoneBody: 'We have switched this email back on.',
    bad: 'That link no longer works', badBody: 'Maybe it was already used. You can also switch it off in Notification settings, in the app or on the website.',
    home: 'Go to Klendar',
  },
  ca: {
    title: 'Donar-se de baixa', body: 'Deixaràs de rebre aquest correu. Es pot tornar a activar a Configuració de notificacions.',
    go: 'Donar-me de baixa', no: 'Continuar rebent-lo',
    done: 'Fet', weekly: 'No tornaràs a rebre el correu setmanal.',
    biz: (n) => `No tornaràs a rebre el resum setmanal de «${n}». Els dels teus altres negocis continuen arribant.`,
    bizAll: 'No tornaràs a rebre el resum setmanal dels teus negocis.',
    enc: 'No tornaràs a rebre correus d’encàrrecs per acceptar. Continuen arribant a l’app i al tauler.',
    back: 'Si te’n penedeixes, es torna a activar a Configuració de notificacions, a l’app o al web.',
    undo: 'Desfer', undone: 'El tornaràs a rebre', undoneBody: 'Hem tornat a activar aquest correu.',
    bad: 'Aquest enllaç ja no funciona', badBody: 'Potser ja es va fer servir. També el pots desactivar a Configuració de notificacions, a l’app o al web.',
    home: 'Anar a Klendar',
  },
  gl: {
    title: 'Darse de baixa', body: 'Deixarás de recibir este correo. Pódese volver acender en Axustes de notificacións.',
    go: 'Darme de baixa', no: 'Seguir recibíndoo',
    done: 'Feito', weekly: 'Non volverás recibir o correo semanal.',
    biz: (n) => `Non volverás recibir o resumo semanal de «${n}». Os dos teus outros negocios seguen chegando.`,
    bizAll: 'Non volverás recibir o resumo semanal dos teus negocios.',
    enc: 'Non volverás recibir correos de encargos por aceptar. Seguen chegando na app e no panel.',
    back: 'Se te arrepintes, vólvese acender en Axustes de notificacións, na app ou na web.',
    undo: 'Desfacer', undone: 'Volverás recibilo', undoneBody: 'Volvemos acender este correo.',
    bad: 'Esa ligazón xa non vale', badBody: 'Quizais xa se usou. Tamén podes apagalo en Axustes de notificacións, na app ou na web.',
    home: 'Ir a Klendar',
  },
  eu: {
    title: 'Harpidetza kendu', body: 'Ez duzu mezu hau gehiago jasoko. Jakinarazpenen ezarpenetan berriro aktiba daiteke.',
    go: 'Harpidetza kendu', no: 'Jasotzen jarraitu',
    done: 'Eginda', weekly: 'Ez duzu asteko mezua gehiago jasoko.',
    biz: (n) => `Ez duzu «${n}» negozioaren asteko laburpena gehiago jasoko. Zure beste negozioenak iristen jarraituko dute.`,
    bizAll: 'Ez duzu zure negozioen asteko laburpena gehiago jasoko.',
    enc: 'Ez duzu onartzeko enkarguen mezurik gehiago jasoko. Aplikazioan eta panelean jasotzen jarraituko dituzu.',
    back: 'Iritziz aldatzen baduzu, Jakinarazpenen ezarpenetan berriro aktiba daiteke, aplikazioan edo webgunean.',
    undo: 'Desegin', undone: 'Berriro jasoko duzu', undoneBody: 'Mezu hau berriro aktibatu dugu.',
    bad: 'Esteka honek ez du balio', badBody: 'Agian dagoeneko erabili zen. Jakinarazpenen ezarpenetan ere desaktiba dezakezu, aplikazioan edo webgunean.',
    home: 'Joan Klendarrera',
  },
  fr: {
    title: 'Se désabonner', body: 'Tu ne recevras plus cet e-mail. Tu peux le réactiver dans les réglages des notifications.',
    go: 'Me désabonner', no: 'Continuer à le recevoir',
    done: 'C’est fait', weekly: 'Tu ne recevras plus l’e-mail hebdomadaire.',
    biz: (n) => `Tu ne recevras plus le résumé hebdomadaire de « ${n} ». Ceux de tes autres commerces continuent d’arriver.`,
    bizAll: 'Tu ne recevras plus le résumé hebdomadaire de tes commerces.',
    enc: 'Tu ne recevras plus d’e-mails sur les précommandes à accepter. Elles restent visibles dans l’app et le tableau de bord.',
    back: 'Si tu changes d’avis, tu peux le réactiver dans les réglages des notifications, dans l’app ou sur le site.',
    undo: 'Annuler', undone: 'Tu le recevras de nouveau', undoneBody: 'Nous avons réactivé cet e-mail.',
    bad: 'Ce lien ne fonctionne plus', badBody: 'Il a peut-être déjà été utilisé. Tu peux aussi le désactiver dans les réglages des notifications, dans l’app ou sur le site.',
    home: 'Aller sur Klendar',
  },
  de: {
    title: 'Abmelden', body: 'Du bekommst diese E-Mail nicht mehr. Du kannst sie in den Benachrichtigungseinstellungen wieder einschalten.',
    go: 'Abmelden', no: 'Weiter erhalten',
    done: 'Erledigt', weekly: 'Du bekommst die wöchentliche E-Mail nicht mehr.',
    biz: (n) => `Du bekommst die Wochenübersicht für „${n}“ nicht mehr. Die für deine anderen Geschäfte kommen weiter.`,
    bizAll: 'Du bekommst die Wochenübersicht deiner Geschäfte nicht mehr.',
    enc: 'Du bekommst keine E-Mails mehr zu offenen Vorbestellungen. Sie erscheinen weiter in der App und im Dashboard.',
    back: 'Wenn du es dir anders überlegst, kannst du sie in den Benachrichtigungseinstellungen wieder einschalten, in der App oder auf der Website.',
    undo: 'Rückgängig machen', undone: 'Du bekommst sie wieder', undoneBody: 'Wir haben diese E-Mail wieder eingeschaltet.',
    bad: 'Dieser Link funktioniert nicht mehr', badBody: 'Vielleicht wurde er schon benutzt. Du kannst sie auch in den Benachrichtigungseinstellungen ausschalten, in der App oder auf der Website.',
    home: 'Zu Klendar',
  },
  it: {
    title: 'Annulla l’iscrizione', body: 'Non riceverai più questa email. Puoi riattivarla nelle impostazioni delle notifiche.',
    go: 'Annulla l’iscrizione', no: 'Continua a riceverla',
    done: 'Fatto', weekly: 'Non riceverai più l’email settimanale.',
    biz: (n) => `Non riceverai più il riepilogo settimanale di «${n}». Quelli delle tue altre attività continuano ad arrivare.`,
    bizAll: 'Non riceverai più il riepilogo settimanale delle tue attività.',
    enc: 'Non riceverai più email sui preordini da accettare. Continuano ad arrivare nell’app e nel pannello.',
    back: 'Se cambi idea, puoi riattivarla nelle impostazioni delle notifiche, nell’app o sul sito.',
    undo: 'Annulla', undone: 'La riceverai di nuovo', undoneBody: 'Abbiamo riattivato questa email.',
    bad: 'Questo link non funziona più', badBody: 'Forse è già stato usato. Puoi anche disattivarla nelle impostazioni delle notifiche, nell’app o sul sito.',
    home: 'Vai su Klendar',
  },
};

/** El idioma del correo (`?lang=`); sin él o desconocido, español. */
const idiomaBaja = (url) => {
  const l = String(url.searchParams.get('lang') || '').slice(0, 2).toLowerCase();
  return IDIOMAS.includes(l) ? l : 'es';
};
const conLang = (lang) => (lang === 'es' ? '' : `?lang=${lang}`);

const pagina = (lang, title, description, body) => html(publicPage({
  contador: false,
  // Sin el testigo: `path` da la canónica y el og:url, y el enlace de
  // baja de cada persona no debe acabar en ningún índice ni caché.
  lang, path: '/baja/', title, description, body,
  head: '<meta name="robots" content="noindex, nofollow">',
}), 200, 'no-store');

export async function onRequestGet(ctx) {
  configure(ctx.env);
  const url = new URL(ctx.request.url);
  const lang = idiomaBaja(url);
  const S = T[lang];
  const token = String(ctx.params.token || '').slice(0, 64);
  const body = `
  <section class="vacio">
    <h1>${esc(S.title)}</h1>
    <p>${esc(S.body)}</p>
    <form class="vacio-botones" method="post" action="/baja/${encodeURIComponent(token)}${conLang(lang)}">
      <button class="pill accent" type="submit">${esc(S.go)}</button>
      <a class="pill" href="${portada(normal(lang))}">${esc(S.no)}</a>
    </form>
  </section>`;
  return pagina(lang, S.title, S.body, body);
}

export async function onRequestPost(ctx) {
  configure(ctx.env);
  const url = new URL(ctx.request.url);
  const lang = idiomaBaja(url);
  return guard(lang, url.pathname, async () => {
    const S = T[lang];
    const token = String(ctx.params.token || '').slice(0, 64);
    const inicio = portada(normal(lang));
    // «Deshacer» (el botón de la página de después): vuelve a encenderlo.
    if (url.searchParams.get('deshacer') === '1') {
      // Una base sin la RPC (404) no es «servicio caído»: se cuenta lo de Ajustes.
      let u = null;
      try {
        u = await rpc('email_optout_undo', { p_token: token });
      } catch (_) {
        u = null;
      }
      if (u?.ok === true) {
        const body = `
  <section class="vacio" role="status">
    <h1>${esc(S.undone)}</h1>
    <p>${esc(S.undoneBody)}</p>
    <div class="vacio-botones"><a class="pill accent" href="${inicio}">${esc(S.home)}</a></div>
  </section>`;
        return pagina(lang, S.undone, S.undoneBody, body);
      }
      // Base sin la RPC o testigo que ya no vale: a Ajustes, como antes.
      const body = `
  <section class="vacio" role="status">
    <h1>${esc(S.bad)}</h1>
    <p>${esc(S.back)}</p>
    <div class="vacio-botones"><a class="pill accent" href="${inicio}">${esc(S.home)}</a></div>
  </section>`;
      return pagina(lang, S.bad, S.back, body);
    }

    const r = await rpc('email_optout', { p_token: token });
    const ok = r?.ok === true;
    const negocio = r?.kind === 'business';
    const nombre = negocio && typeof r?.business === 'string' && r.business.trim() ? r.business.trim().slice(0, 120) : '';
    const titulo = ok ? S.done : S.bad;
    // R1 · A-91: el correo de encargos por aceptar (testigo `preorders`).
    const lo = r?.kind === 'preorders' ? S.enc : negocio ? (nombre ? S.biz(nombre) : S.bizAll) : S.weekly;
    const texto = ok ? `${lo} ${S.back}` : S.badBody;
    // Deshacer solo con una base que lo sabe hacer (devuelve `undo`).
    const deshacer = ok && r?.undo === true
      ? `<form method="post" action="/baja/${encodeURIComponent(token)}?deshacer=1${lang === 'es' ? '' : `&amp;lang=${lang}`}">
      <button class="pill" type="submit">${esc(S.undo)}</button>
    </form>`
      : '';
    const body = `
  <section class="vacio" role="status">
    <h1>${esc(titulo)}</h1>
    <p>${esc(texto)}</p>
    <div class="vacio-botones"><a class="pill accent" href="${inicio}">${esc(S.home)}</a>${deshacer}</div>
  </section>`;
    return pagina(lang, titulo, texto, body);
  });
}

// HEAD igual que GET (el middleware quita el cuerpo): comprobadores de enlaces
// y vigilantes de caídas preguntan con HEAD, y sin esto Cloudflare da 404.
export const onRequestHead = onRequestGet;
