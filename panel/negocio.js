/* Panel del negocio: Negocio (o «Entidad»), como la pestaña Negocio del modo
 * negocio de la app (RUNBOOK §4zzb, parte 5, y §4zzz-panelapp; app
 * `business_index.dart` y `business_tools_catalog.dart`). Todas las
 * herramientas a la vista, por grupos y en el mismo orden que la app:
 * Tu ficha · Que vuelvan · En el local (en una entidad, «Pantallas y gente»)
 * · Agenda y equipo · Cifras, plan y ayuda y, al final, lo delicado del
 * propietario y «Salir del equipo». Arriba, la ficha (logo, dirección y
 * «Completa al X %») y, recién dado de alta, «Primeros pasos».
 *
 * Qué baldosa sale lo deciden las mismas condiciones que la app
 * (`BizTool.visibleFor` y `opensFor`): el papel (el personal ve lo suyo y
 * nada de importes), el tipo de negocio (`features` de
 * `business_tools_overview`, con lo que ya usa siempre a la vista), sin local
 * fijo (organizador o entidad), entidad y los interruptores (sorteos). Un
 * grupo que se quedaría con una sola baldosa se une al de antes (Iván, 18-11,
 * opción B). Cada baldosa abre la pantalla de siempre, en su dirección de
 * siempre (`/panel/ficha`, `/panel/sellos`…). Antes, esto estaba repartido entre «Lo
 * esencial» y «Tu negocio» del resumen, «Más herramientas» y el menú.
 *
 * `/panel/negocio/<grupo>` baja a ese grupo (el submenú de la izquierda).
 *
 * Va después de panel.js y herramientas.js y usa lo suyo (`PAGES`, `rpc`,
 * `BIZ`, `gestiona`, `herrAhora`, `herrEstado`, `herrSi`, `herrNum`,
 * `herrLleva`, `icono`, `ms`, `esc`, `bi`). Los nombres de aquí empiezan por
 * `neg`.
 */
'use strict';

/** Los sorteos con su interruptor (`app_config.giveaways`), cuando se sabe:
 * hasta entonces, sin su baldosa (como la app). */
let NEG_SORTEOS = false;

/** Lo escrito en «Buscar herramienta» (se queda al volver de una herramienta
 * mientras dura la página; al cambiar de negocio, vacío). */
let NEG_BUSQUEDA = '';
let NEG_BUSQUEDA_DE = null;

// <generado:buscar> Lo escribe `python tool/export_buscar_herramientas.py` (en la app)
// a partir de tool/herramientas_buscar.json: no se edita a mano. Las palabras
// de cada herramienta, sin tildes y en minúsculas, por idioma (las mismas que
// `kToolSearchWords` de la app).
const NEG_PALABRAS = {
  profileEdit: {"es":["ficha","perfil","editar","datos","fotos","logo","descripcion","portada","direccion","telefono"],"en":["page","profile","edit","details","photos","logo","description","cover","address","phone"],"ca":["fitxa","perfil","editar","dades","fotos","logotip","descripcio","adreca","telefon"],"gl":["ficha","perfil","editar","datos","fotos","logotipo","descricion","enderezo","telefono"],"eu":["fitxa","profila","editatu","datuak","argazkiak","logoa","deskribapena","helbidea","telefonoa"],"fr":["fiche","profil","modifier","infos","photos","logo","description","adresse","telephone"],"de":["profil","seite","bearbeiten","daten","fotos","logo","beschreibung","adresse","telefon"],"it":["scheda","profilo","modificare","dati","foto","logo","descrizione","indirizzo","telefono"]},
  viewPublic: {"es":["ver","como se ve","vista previa","publica","lo que ven los clientes"],"en":["view","preview","public","how it looks"],"ca":["veure","com es veu","vista previa","publica"],"gl":["ver","como se ve","vista previa","publica"],"eu":["ikusi","nola ikusten den","aurrebista","publikoa"],"fr":["voir","apercu","public"],"de":["ansicht","vorschau","offentlich"],"it":["vedere","anteprima","pubblica"]},
  hours: {"es":["horario","horas","abierto","apertura","abre","cierra"],"en":["hours","opening hours","open","closing time","schedule"],"ca":["horari","hores","obert","obertura","tanca"],"gl":["horario","horas","aberto","apertura","pecha"],"eu":["ordutegia","orduak","irekita","irekiera"],"fr":["horaires","heures","ouverture","ouvert"],"de":["offnungszeiten","uhrzeit","geoffnet","zeiten"],"it":["orari","ore","apertura","aperto"]},
  menu: {"es":["carta","menu","platos","precios","lista de precios","servicios","productos","tarifas","alergenos"],"en":["menu","dishes","prices","price list","services","products","allergens"],"ca":["carta","menu","plats","preus","serveis","productes","tarifes","al·lergens"],"gl":["carta","menu","pratos","prezos","servizos","produtos","tarifas","alerxenos"],"eu":["karta","menua","platerak","prezioak","zerbitzuak","produktuak","alergenoak"],"fr":["carte","menu","plats","prix","services","produits","tarifs","allergenes"],"de":["speisekarte","karte","menu","gerichte","preise","leistungen","produkte","allergene"],"it":["menu","carta","piatti","prezzi","listino","servizi","prodotti","allergeni"]},
  highlights: {"es":["que pedir","recomendado","especialidad","lo mejor","destacado"],"en":["what to order","recommended","specialty","highlights"],"ca":["que demanar","recomanat","especialitat","destacat"],"gl":["que pedir","recomendado","especialidade","destacado"],"eu":["zer eskatu","gomendatua","espezialitatea"],"fr":["que commander","recommande","specialite"],"de":["empfehlung","spezialitat","was bestellen"],"it":["cosa ordinare","consigliato","specialita"]},
  venueInfo: {"es":["local","como es","terraza","accesible","mascotas","aparcamiento","dietas","vegano","sin gluten"],"en":["venue","place","terrace","accessible","pets","parking","diets","vegan","gluten free"],"ca":["local","com es","terrassa","accessible","mascotes","aparcament","dietes","vega"],"gl":["local","como e","terraza","accesible","mascotas","aparcadoiro","dietas","vegano"],"eu":["lokala","terraza","irisgarria","maskotak","aparkalekua","dietak","beganoa"],"fr":["lieu","etablissement","terrasse","accessible","animaux","parking","regimes","vegan"],"de":["lokal","terrasse","barrierefrei","haustiere","parkplatz","vegan","glutenfrei"],"it":["locale","terrazza","accessibile","animali","parcheggio","diete","vegano"]},
  links: {"es":["reservar","pedir","enlaces","web","redes","instagram","contacto","whatsapp","a domicilio"],"en":["book","booking","order","links","website","social","instagram","contact","delivery"],"ca":["reservar","demanar","enllacos","web","xarxes","contacte"],"gl":["reservar","pedir","ligazons","web","redes","contacto"],"eu":["erreserbatu","eskatu","estekak","webgunea","sareak","kontaktua"],"fr":["reserver","commander","liens","site","reseaux","contact"],"de":["reservieren","bestellen","links","website","kontakt"],"it":["prenotare","ordinare","link","sito","social","contatto"]},
  closures: {"es":["cerrado","dias cerrados","vacaciones","festivo","puente","cerrar","cierre","cerramos","festivos"],"en":["closed","closed days","holidays","bank holiday","close","closing","closure"],"ca":["tancat","dies tancats","vacances","festiu","tancar","tancament"],"gl":["pechado","dias pechados","vacacions","festivo","pechar","peche"],"eu":["itxita","itxitako egunak","oporrak","jaieguna","itxi","itxiera"],"fr":["ferme","jours de fermeture","vacances","conges","ferie","fermer","fermeture"],"de":["geschlossen","ruhetage","urlaub","feiertag","schließen","schließung"],"it":["chiuso","giorni di chiusura","ferie","festivo","chiudere","chiusura"]},
  reviews: {"es":["resenas","opiniones","valoraciones","estrellas","comentarios"],"en":["reviews","ratings","stars","feedback"],"ca":["ressenyes","opinions","valoracions","estrelles"],"gl":["recensions","opinions","valoracions","estrelas"],"eu":["iritziak","balorazioak","izarrak"],"fr":["avis","notes","etoiles","commentaires"],"de":["bewertungen","rezensionen","sterne"],"it":["recensioni","opinioni","valutazioni","stelle"]},
  questions: {"es":["preguntas","dudas","consultas","responder"],"en":["questions","ask","answers","reply"],"ca":["preguntes","dubtes","consultes","respondre"],"gl":["preguntas","dubidas","consultas","responder"],"eu":["galderak","zalantzak","erantzun"],"fr":["questions","reponses","repondre"],"de":["fragen","antworten"],"it":["domande","dubbi","risposte"]},
  closedReports: {"es":["estaba cerrado","avisos","quejas"],"en":["it was closed","reports","complaints"],"ca":["estava tancat","avisos","queixes"],"gl":["estaba pechado","avisos","queixas"],"eu":["itxita zegoen","abisuak","kexak"],"fr":["c'etait ferme","signalements","plaintes"],"de":["war geschlossen","meldungen","beschwerden"],"it":["era chiuso","segnalazioni","reclami"]},
  loyalty: {"es":["fidelizar","fidelidad","clientes habituales","que vuelvan"],"en":["loyalty","regulars","repeat customers"],"ca":["fidelitzar","fidelitat","clients habituals"],"gl":["fidelizar","fidelidade","clientes habituais"],"eu":["fidelizatu","leialtasuna","bezero ohikoak"],"fr":["fideliser","fidelite","habitues"],"de":["treue","kundenbindung","stammkunden"],"it":["fidelizzare","fedelta","clienti abituali"]},
  stamps: {"es":["sellos","tarjeta","tarjeta de sellos","fidelizar","fidelidad","puntos","cliente habitual"],"en":["stamps","stamp card","loyalty card","loyalty","points","punch card"],"ca":["segells","targeta","fidelitzar","fidelitat","punts"],"gl":["selos","tarxeta","fidelizar","fidelidade","puntos"],"eu":["zigiluak","txartela","fidelizatu","leialtasuna","puntuak"],"fr":["tampons","carte de fidelite","fideliser","fidelite","points"],"de":["stempel","stempelkarte","treuekarte","treue","punkte"],"it":["timbri","tessera","carta fedelta","fidelizzare","punti"]},
  points: {"es":["puntos","programa de puntos","premios","canjear","pendientes","fidelizar"],"en":["points","points program","rewards","redeem","pending","loyalty"],"ca":["punts","programa de punts","premis","bescanviar","pendents"],"gl":["puntos","programa de puntos","premios","cambiar","pendentes"],"eu":["puntuak","puntu programa","sariak","trukatu","zain"],"fr":["points","programme de points","recompenses","echanger","en attente"],"de":["punkte","punkteprogramm","pramien","einlosen","ausstehend"],"it":["punti","programma punti","premi","riscattare","in attesa"]},
  passes: {"es":["bonos","bono","abono","pack","sesiones","prepago","clases"],"en":["passes","pass","bundle","prepaid","sessions","classes"],"ca":["bons","bo","abonament","paquet","sessions","classes"],"gl":["bonos","bono","abono","paquete","sesions","clases"],"eu":["bonuak","bonua","abonamendua","saioak","klaseak"],"fr":["carnets","carnet","forfait","abonnement","seances","cours"],"de":["passe","mehrfachkarte","zehnerkarte","abo","sitzungen","kurse"],"it":["carnet","abbonamento","pacchetto","sessioni","lezioni"]},
  spot: {"es":["dar en el momento","momento","chupito","invitar","invitacion","regalo","qr","al momento"],"en":["give on the spot","on the spot","shot","treat","on the house","gift","qr"],"ca":["donar al moment","moment","xopet","convidar","regal","qr"],"gl":["dar no momento","momento","chupito","convidar","agasallo","qr"],"eu":["une berean eman","une berean","txupitoa","gonbidatu","oparia","qr"],"fr":["donner sur le moment","sur le moment","shot","offrir","cadeau","qr"],"de":["sofort geben","sofort","kurzer","einladen","geschenk","qr"],"it":["dare al momento","al momento","cicchetto","offrire","omaggio","qr"]},
  coupon: {"es":["cupon","descuento","proxima visita","vale","que vuelvan"],"en":["coupon","discount","next visit","voucher"],"ca":["cupo","descompte","propera visita","val"],"gl":["cupon","desconto","proxima visita","vale"],"eu":["kupoia","deskontua","hurrengo bisita","bonua"],"fr":["coupon","reduction","prochaine visite","bon"],"de":["gutschein","rabatt","nachster besuch","coupon"],"it":["coupon","sconto","prossima visita","buono"]},
  birthday: {"es":["cumpleanos","cumple","regalo"],"en":["birthday","gift","present"],"ca":["aniversari","regal"],"gl":["aniversario","cumpreanos","agasallo"],"eu":["urtebetetzea","oparia"],"fr":["anniversaire","cadeau"],"de":["geburtstag","geschenk"],"it":["compleanno","regalo"]},
  thanks: {"es":["agradecer","gracias","habituales","premiar"],"en":["thank","thanks","regulars","reward"],"ca":["agrair","gracies","habituals","premiar"],"gl":["agradecer","grazas","habituais","premiar"],"eu":["eskertu","eskerrik asko","ohikoak","saritu"],"fr":["remercier","merci","habitues","recompenser"],"de":["danken","dankeschon","stammgaste","belohnen"],"it":["ringraziare","grazie","abituali","premiare"]},
  message: {"es":["avisar","mensaje","notificacion","enviar","clientes","comunicado"],"en":["notify","message","notification","send","customers","announcement"],"ca":["avisar","missatge","notificacio","enviar","clients"],"gl":["avisar","mensaxe","notificacion","enviar","clientes"],"eu":["abisatu","mezua","jakinarazpena","bidali","bezeroak"],"fr":["prevenir","message","notification","envoyer","clients"],"de":["benachrichtigen","nachricht","mitteilung","senden","kunden"],"it":["avvisare","messaggio","notifica","inviare","clienti"]},
  firstVisit: {"es":["primera visita","clientes nuevos","nuevos clientes","bienvenida"],"en":["first visit","new customers","welcome"],"ca":["primera visita","clients nous","benvinguda"],"gl":["primeira visita","clientes novos","benvida"],"eu":["lehen bisita","bezero berriak","ongietorria"],"fr":["premiere visite","nouveaux clients","bienvenue"],"de":["erster besuch","neukunden","willkommen"],"it":["prima visita","nuovi clienti","benvenuto"]},
  exclusives: {"es":["exclusivas","exclusiva","favoritos","vip"],"en":["exclusives","exclusive","favourites","vip"],"ca":["exclusives","exclusiva","preferits","vip"],"gl":["exclusivas","exclusiva","favoritos","vip"],"eu":["esklusiboak","gogokoak","vip"],"fr":["exclusivites","exclusif","favoris","vip"],"de":["exklusiv","favoriten","vip"],"it":["esclusive","esclusiva","preferiti","vip"]},
  giveaways: {"es":["sorteos","sorteo","premio","concurso","rifa"],"en":["giveaways","giveaway","raffle","prize","contest"],"ca":["sortejos","sorteig","premi","concurs"],"gl":["sorteos","sorteo","premio","concurso"],"eu":["zozketak","zozketa","saria","lehiaketa"],"fr":["tirage au sort","concours","jeu concours","lot"],"de":["gewinnspiel","verlosung","preis"],"it":["estrazioni","sorteggio","concorso","premio"]},
  queue: {"es":["cola","cola virtual","turno","turnos","numero","esperar","espera","fila"],"en":["queue","line","turn","ticket","number","waiting"],"ca":["cua","torn","torns","numero","espera"],"gl":["cola","quenda","numero","espera"],"eu":["ilara","txanda","zenbakia","itxaron"],"fr":["file d'attente","file","tour","numero","attente"],"de":["warteschlange","schlange","nummer","warten"],"it":["coda","turno","numero","attesa"]},
  capacity: {"es":["aforo","capacidad","personas dentro","contador","puerta","lleno"],"en":["capacity","people inside","counter","door","full","headcount"],"ca":["aforament","capacitat","comptador","porta","ple"],"gl":["aforo","capacidade","contador","porta","cheo"],"eu":["edukiera","kontagailua","atea","beteta"],"fr":["capacite","jauge","compteur","porte","complet"],"de":["kapazitat","besucherzahl","zahler","tur","voll"],"it":["capienza","capacita","contatore","porta","pieno"]},
  orders: {"es":["pedidos","pedido listo","avisador","te aviso","aviso cuando este listo","recoger","comanda","barra"],"en":["orders","order ready","pager","ready alert","pick up","collect"],"ca":["comandes","comanda llesta","avisador","t'aviso","recollir"],"gl":["pedidos","pedido listo","avisador","avisote","recoller"],"eu":["eskaerak","eskaera prest","abisatzailea","jaso"],"fr":["commandes","commande prete","bipeur","je te previens","retirer"],"de":["bestellungen","bestellung fertig","pager","abholen"],"it":["ordini","ordine pronto","avvisatore","ritiro"]},
  preorders: {"es":["encargos","encargar","encargo","pedidos por adelantado","recoger","tartas"],"en":["pre-orders","preorders","order ahead","pick up","cakes"],"ca":["encarrecs","encarregar","recollir","pastissos"],"gl":["encargas","encargar","recoller","tartas"],"eu":["enkarguak","enkargatu","jaso","tartak"],"fr":["precommandes","commander a l'avance","retrait","gateaux"],"de":["vorbestellungen","vorbestellen","abholen","torten"],"it":["ordinazioni","ordinare in anticipo","ritiro","torte"]},
  dailyMenu: {"es":["menu del dia","menu","mediodia","comida","primer plato"],"en":["daily menu","set menu","lunch menu","lunch"],"ca":["menu del dia","migdia","dinar"],"gl":["menu do dia","mediodia","xantar"],"eu":["eguneko menua","eguerdia","bazkaria"],"fr":["menu du jour","formule","dejeuner"],"de":["tagesmenu","mittagsmenu","mittagstisch"],"it":["menu del giorno","pranzo"]},
  beforeClosing: {"es":["antes de cerrar","sobras","lo que sobra","excedente","desperdicio","ultima hora"],"en":["before closing","leftovers","surplus","food waste","last minute"],"ca":["abans de tancar","sobres","excedent","malbaratament"],"gl":["antes de pechar","sobras","excedente","desperdicio"],"eu":["itxi aurretik","soberakinak","xahutzea"],"fr":["avant la fermeture","invendus","anti-gaspi","derniere minute"],"de":["vor ladenschluss","reste","lebensmittelrettung","uberschuss"],"it":["prima di chiudere","avanzi","invenduto","spreco"]},
  tableQr: {"es":["wifi","qr de mesa","mesa","contrasena","clave","internet"],"en":["wi-fi","wifi","table qr","password","internet"],"ca":["wifi","qr de taula","taula","contrasenya"],"gl":["wifi","qr de mesa","mesa","contrasinal"],"eu":["wifia","mahaiko qr","mahaia","pasahitza"],"fr":["wi-fi","wifi","qr de table","mot de passe"],"de":["wlan","wifi","tisch-qr","passwort"],"it":["wi-fi","wifi","qr del tavolo","password"]},
  poster: {"es":["cartel","qr","imprimir","poster","escaparate"],"en":["poster","qr","print","sign"],"ca":["cartell","qr","imprimir","poster"],"gl":["cartel","qr","imprimir","poster"],"eu":["kartela","qr","inprimatu"],"fr":["affiche","qr","imprimer"],"de":["plakat","poster","qr","drucken"],"it":["cartello","locandina","qr","stampare"]},
  sticker: {"es":["pegatina","escaparate","cristal","vinilo","qr","encuentranos"],"en":["sticker","window","decal","qr"],"ca":["adhesiu","aparador","vidre","qr"],"gl":["adhesivo","escaparate","cristal","qr"],"eu":["pegatina","erakusleihoa","beira","qr"],"fr":["autocollant","vitrine","vitre","qr"],"de":["aufkleber","schaufenster","qr"],"it":["adesivo","vetrina","qr"]},
  tv: {"es":["tele","television","pantalla","tv","poner en la tele"],"en":["tv","television","screen","display"],"ca":["tele","televisio","pantalla","tv"],"gl":["tele","television","pantalla","tv"],"eu":["telebista","pantaila","tb"],"fr":["tele","television","ecran","tv"],"de":["fernseher","bildschirm","tv"],"it":["tv","televisione","schermo"]},
  broadcasts: {"es":["partidos","partido","futbol","deporte","ver el partido","liga"],"en":["matches","match","football","sport","game","fixtures"],"ca":["partits","partit","futbol","esport"],"gl":["partidos","partido","futbol","deporte"],"eu":["partidak","partida","futbola","kirola"],"fr":["matchs","match","football","sport"],"de":["spiele","fußball","sport","ubertragung"],"it":["partite","partita","calcio","sport"]},
  groups: {"es":["grupos","empresas","cenas de empresa","celebraciones","despedidas","eventos privados"],"en":["groups","companies","corporate","celebrations","parties"],"ca":["grups","empreses","sopars d'empresa","celebracions"],"gl":["grupos","empresas","ceas de empresa","celebracions"],"eu":["taldeak","enpresak","ospakizunak"],"fr":["groupes","entreprises","seminaires","fetes"],"de":["gruppen","firmen","firmenfeiern","feiern"],"it":["gruppi","aziende","cene aziendali","feste"]},
  webWidget: {"es":["web","pagina web","widget","insertar","codigo"],"en":["website","widget","embed","code"],"ca":["web","pagina web","widget","incrustar","codi"],"gl":["web","paxina web","widget","inserir","codigo"],"eu":["webgunea","widgeta","txertatu","kodea"],"fr":["site web","widget","integrer","code"],"de":["website","widget","einbinden","code"],"it":["sito web","widget","incorporare","codice"]},
  series: {"es":["series","repetir","se repite","cada semana","semanal","automatico","programar","lo que se repite","otras fechas"],"en":["series","repeat","recurring","weekly","schedule","automatic","what repeats","other dates"],"ca":["series","repetir","cada setmana","setmanal","programar","el que es repeteix","altres dates"],"gl":["series","repetir","cada semana","semanal","programar","o que se repite","outras datas"],"eu":["serieak","errepikatu","astero","programatu","errepikatzen dena","beste data batzuk"],"fr":["series","repeter","recurrent","chaque semaine","programmer","ce qui se repete","autres dates"],"de":["serien","wiederholen","wochentlich","planen","was sich wiederholt","weitere termine"],"it":["serie","ripetere","ogni settimana","settimanale","programmare","cio che si ripete","altre date"]},
  calendar: {"es":["calendario","agenda","fechas","eventos","programacion"],"en":["calendar","agenda","dates","events"],"ca":["calendari","agenda","dates","esdeveniments"],"gl":["calendario","axenda","datas","eventos"],"eu":["egutegia","agenda","datak","ekitaldiak"],"fr":["calendrier","agenda","dates","evenements"],"de":["kalender","termine","veranstaltungen"],"it":["calendario","agenda","date","eventi"]},
  team: {"es":["equipo","empleados","trabajadores","personal","camareros","encargado","invitar","permisos"],"en":["team","staff","employees","workers","manager","invite","permissions"],"ca":["equip","empleats","treballadors","personal","encarregat","convidar"],"gl":["equipo","empregados","traballadores","persoal","encargado","convidar"],"eu":["taldea","langileak","enplegatuak","arduraduna","gonbidatu"],"fr":["equipe","employes","personnel","salaries","gerant","inviter"],"de":["team","mitarbeiter","personal","angestellte","einladen"],"it":["squadra","team","dipendenti","personale","responsabile","invitare"]},
  promoters: {"es":["rrpp","relaciones publicas","promotores","comision","enlace"],"en":["promoters","pr","public relations","commission"],"ca":["rrpp","relacions publiques","promotors","comissio"],"gl":["rrpp","relacions publicas","promotores","comision"],"eu":["rrpp","harreman publikoak","sustatzaileak","komisioa"],"fr":["promoteurs","relations publiques","rp","commission"],"de":["promoter","pr","offentlichkeitsarbeit","provision"],"it":["pr","promoter","pubbliche relazioni","commissione"]},
  door: {"es":["listas","lista","puerta","invitados","esta noche","entrada","portero"],"en":["lists","guest list","door","tonight","entry"],"ca":["llistes","llista","porta","convidats","aquesta nit","entrada"],"gl":["listas","lista","porta","convidados","esta noite","entrada"],"eu":["zerrendak","zerrenda","atea","gonbidatuak","gaur gauean","sarrera"],"fr":["listes","liste","porte","invites","ce soir","entree"],"de":["listen","gasteliste","tur","heute abend","einlass"],"it":["liste","lista","porta","invitati","stasera","ingresso"]},
  report: {"es":["cifras","estadisticas","informe","numeros","visitas","resultados","datos"],"en":["stats","statistics","report","numbers","insights","results"],"ca":["xifres","estadistiques","informe","numeros","resultats"],"gl":["cifras","estatisticas","informe","numeros","resultados"],"eu":["zifrak","estatistikak","txostena","emaitzak"],"fr":["chiffres","statistiques","rapport","resultats"],"de":["zahlen","statistik","bericht","ergebnisse"],"it":["cifre","statistiche","rapporto","numeri","risultati"]},
  plan: {"es":["plan","suscripcion","pago","factura","cuota","pausar"],"en":["plan","subscription","billing","invoice","payment","pause"],"ca":["pla","subscripcio","pagament","factura","quota","pausar"],"gl":["plan","subscricion","pagamento","factura","cota","pausar"],"eu":["plana","harpidetza","ordainketa","faktura","kuota","pausatu"],"fr":["formule","abonnement","paiement","facture","pause"],"de":["tarif","abo","zahlung","rechnung","pausieren"],"it":["piano","abbonamento","pagamento","fattura","pausa"]},
  help: {"es":["ayuda","preguntas frecuentes","dudas","como se hace","soporte"],"en":["help","faq","support","how to"],"ca":["ajuda","preguntes frequents","dubtes","suport"],"gl":["axuda","preguntas frecuentes","dubidas","soporte"],"eu":["laguntza","ohiko galderak","zalantzak"],"fr":["aide","faq","questions frequentes","assistance"],"de":["hilfe","faq","haufige fragen","support"],"it":["aiuto","faq","domande frequenti","assistenza"]},
  assistant: {"es":["asistente","preguntar","chat","ia"],"en":["assistant","ask","chat","ai"],"ca":["assistent","preguntar","xat","ia"],"gl":["asistente","preguntar","chat","ia"],"eu":["laguntzailea","galdetu","txata","aa"],"fr":["assistant","demander","chat","ia"],"de":["assistent","fragen","chat","ki"],"it":["assistente","chiedere","chat","ia"]},
};
// </generado:buscar>

/** Quién mira y qué negocio es (`BizToolsContext` de la app). `o` es lo
 * último de `business_tools_overview` (del navegador mientras llega). */
function negContexto() {
  const ent = typeof esEntidad === 'function' && esEntidad();
  const org = esOrganizador();
  return {
    o: herrAhora(), edit: gestiona(), owner: esPropietario(), staff: !gestiona(),
    ent, venue: !org && !ent, sorteos: NEG_SORTEOS === true,
    // P09 · A-81: sitio sensible (salud, ONG…). Sin la migración, no.
    sens: herrAhora()?.loyalty_sensitive === true,
  };
}
/** ¿Su tipo lleva [k] o ya lo usa? Sin datos aún, no (como la app). Con
 * `c.cualquierTipo` (para «Otras herramientas»), sin mirar su tipo. */
const negLleva = (c, k, usa) => !!c.o && (!!c.cualquierTipo || herrLleva(c.o, k, usa(c.o)));
/** Menú del día, antes de cerrar y partidos: la base ya dice si se sugiere
 * (su tipo o ya lo usa, y con local). Con `c.cualquierTipo`, también si solo
 * falta porque su tipo no lo trae (`features[k]` en false). Como la app
 * (`suggestedOr`). */
const negSugerido = (c, k) => herrSi(c.o, k, 'suggested') || (!!c.cualquierTipo && c.o?.features?.[k] === false);

/** Las herramientas, en el orden de la app: [clave, grupo, icono, nombre
 * corto (la baldosa), nombre completo (lector de pantalla), adónde va (una
 * dirección, o una función que la da, o «widget»), si sale]. */
function negHerramientas(c) {
  const tipo = typeof tipoCarta === 'function' ? tipoCarta() : 'menu';
  const carta = typeof segunCarta === 'function'
    ? segunCarta([bi('Carta', 'Menu'), bi('Servicios', 'Services'), bi('Productos', 'Products'), bi('Precios', 'Prices')], tipo)
    : bi('Carta', 'Menu');
  const ficha = `${APP_URL}/b/${encodeURIComponent(BIZ.id)}`;
  const aforoOn = herrSi(c.o, 'capacity', 'enabled');
  const encargos = herrNum(c.o, 'preorders', 'items_all') > 0;
  return [
    // ── Tu ficha ──
    ['profileEdit', 'tu-ficha', 'storefront', bi('Editar ficha', 'Edit page'), null, '/panel/ficha', c.edit],
    ['viewPublic', 'tu-ficha', 'visibility', bi('Cómo se ve', 'How it looks'), bi('Ver cómo se ve', 'See how it looks'), ficha, true],
    ['hours', 'tu-ficha', 'schedule', bi('Horario', 'Opening hours'), null, '/panel/ficha/horario', c.edit && c.venue],
    ['menu', 'tu-ficha', 'restaurant_menu', carta, null, '/panel/carta',
      c.edit && negLleva(c, 'menu', (o) => herrNum(o, 'menu', 'items') > 0 || herrNum(o, 'menu', 'files') > 0)],
    ['highlights', 'tu-ficha', 'star', bi('Qué pedir', 'What to order'), bi('Qué pedir aquí', 'What to order here'), '/panel/ficha/que-pedir', c.edit && c.venue],
    ['venueInfo', 'tu-ficha', 'deck', bi('Tu local', 'Your place'), bi('Cómo es tu local', 'About your place'), '/panel/ficha/local', c.edit && c.venue],
    ['links', 'tu-ficha', 'link', bi('Reservar y pedir', 'Book and order'), null, '/panel/ficha/contacto?a=enlaces', c.edit],
    ['closures', 'tu-ficha', 'event_busy', bi('Días cerrados', 'Closed days'), null, '/panel/cerrados', c.edit && c.venue],
    ['reviews', 'tu-ficha', 'reviews', bi('Reseñas', 'Reviews'), null, '/panel/resenas', true],
    ['questions', 'tu-ficha', 'contact_support', bi('Preguntas', 'Questions'), null, '/panel/preguntas', true],
    ['closedReports', 'tu-ficha', 'no_meeting_room', bi('Estaba cerrado', 'It was closed'), null, '/panel/estaba-cerrado', c.edit && c.venue],
    // ── Que vuelvan (nada para una entidad). «Fidelizar» entero, solo al
    // personal: lo mira todo ahí, también lo que no abre. ──
    ['loyalty', 'que-vuelvan', 'favorite', bi('Fidelizar', 'Loyalty'), null, '/panel/fidelizar', !c.ent && c.staff],
    // P09 · A-81: en un sitio sensible, sellos, bonos y cumpleaños solo si
    // ya se usan (para cerrarlos); cupón, agradecer y avisar, no.
    ['stamps', 'que-vuelvan', 'approval', bi('Sellos', 'Stamps'), bi('Tarjetas de sellos', 'Stamp cards'), '/panel/sellos',
      !c.ent && (!c.sens || herrNum(c.o, 'stamps', 'active') > 0 || herrNum(c.o, 'stamps', 'cards') > 0)],
    // P09 · A-23: «Puntos» para quien gestiona, con el programa encendido
    // (en prod sin la migración, `points` no llega: sin baldosa).
    ['points', 'que-vuelvan', 'stars', bi('Puntos', 'Points'), null, '/panel/puntos',
      !c.ent && c.edit && !!c.o?.points?.on && (!c.sens || !!c.o?.points?.enabled)],
    ['passes', 'que-vuelvan', 'confirmation_number', bi('Bonos', 'Passes'), null, '/panel/bonos',
      !c.ent && (!c.sens || herrNum(c.o, 'passes', 'on_sale') > 0 || herrNum(c.o, 'passes', 'sold_30d') > 0)],
    // P09 · A-153: «Dar en el momento» también en el buscador.
    ['spot', 'que-vuelvan', 'qr_code_2', bi('Dar ahora', 'Give now'), bi('Dar en el momento', 'Give on the spot'), '/panel/momento', !c.ent],
    ['coupon', 'que-vuelvan', 'redeem', bi('Cupón', 'Coupon'), bi('Cupón para la próxima visita', 'Coupon for the next visit'), '/panel/cupon', !c.ent && !c.sens],
    ['birthday', 'que-vuelvan', 'cake', bi('Cumpleaños', 'Birthday'), bi('Regalo de cumpleaños', 'Birthday gift'), '/panel/cumpleanos',
      !c.ent && (!c.sens || herrSi(c.o, 'birthday', 'enabled'))],
    ['thanks', 'que-vuelvan', 'volunteer_activism', bi('Agradecer', 'Thank'), bi('Agradecer a los habituales', 'Thank your regulars'), '/panel/habituales', !c.ent && c.edit && !c.sens],
    ['message', 'que-vuelvan', 'campaign', bi('Avisar', 'Notify'), bi('Avisar a mis clientes', 'Message my customers'), '/panel/mensajes', !c.ent && c.edit && !c.sens],
    ['firstVisit', 'que-vuelvan', 'waving_hand', bi('Primera visita', 'First visit'), bi('Ofertas de primera visita', 'First-visit offers'), '/panel/publicaciones/nueva-flash?primera=1', !c.ent && c.edit],
    ['exclusives', 'que-vuelvan', 'lock', bi('Exclusivas', 'Exclusives'), bi('Exclusivas para favoritos o clientes', 'Exclusives for favourites or customers'), '/panel/publicaciones/nueva-flash?exclusiva=1', !c.ent && c.edit],
    ['giveaways', 'que-vuelvan', 'celebration', bi('Sorteos', 'Giveaways'), null, '/panel/sorteos', !c.ent && c.sorteos],
    // ── En el local («Pantallas y gente» en una entidad) ──
    ['queue', 'en-el-local', 'people', bi('Cola virtual', 'Virtual queue'), null, '/panel/cola',
      !c.ent && negLleva(c, 'queue', (o) => herrSi(o, 'queue', 'open') || herrSi(o, 'queue', 'used_30d'))],
    ['capacity', 'en-el-local', 'exposure_plus_1', bi('Aforo', 'Capacity'), bi('Aforo en directo', 'Live capacity'), aforoOn ? '/panel/aforo' : '/panel/aforo/ajustes',
      c.venue && (c.edit || aforoOn) && negLleva(c, 'capacity', (o) => herrSi(o, 'capacity', 'enabled'))],
    // «Te aviso cuando esté listo»: hasta que se pueda activar, sin baldosa.
    ['orders', 'en-el-local', 'takeout_dining', bi('Pedido listo', 'Order ready'), bi('Te aviso cuando esté listo', 'Ready alert'), '/panel/pedidos',
      !c.ent && (c.edit || herrSi(c.o, 'orders', 'enabled')) && negLleva(c, 'orders', (o) => herrSi(o, 'orders', 'enabled'))
      && (herrSi(c.o, 'orders', 'enabled') || c.o?.orders_available !== false)],
    ['preorders', 'en-el-local', 'shopping_basket', bi('Encargos', 'Pre-orders'), null, encargos ? '/panel/encargos' : '/panel/encargos-cosas',
      herrSi(c.o, 'preorders', 'enabled') && !c.ent && (c.edit || encargos) && negLleva(c, 'preorders', (o) => herrNum(o, 'preorders', 'items_all') > 0)],
    ['dailyMenu', 'en-el-local', 'restaurant_menu', bi('Menú del día', 'Daily menu'), null, '/panel/menu-del-dia', c.edit && c.venue && negSugerido(c, 'daily_menu')],
    ['beforeClosing', 'en-el-local', 'shopping_bag', bi('Antes de cerrar', 'Before closing'), null, '/panel/antes-de-cerrar', c.edit && c.venue && negSugerido(c, 'before_closing')],
    ['tableQr', 'en-el-local', 'wifi', bi('Wifi', 'Wi-Fi'), bi('Wifi para clientes', 'Wi-Fi for customers'), '/panel/wifi-clientes',
      c.edit && c.venue && negLleva(c, 'table_qr', (o) => herrSi(o, 'table_qr', 'wifi') || herrSi(o, 'table_qr', 'has'))],
    // Una entidad, el de su agenda («Sigue nuestra agenda»; §4zzz-propent).
    ['poster', 'en-el-local', 'qr_code_2', bi('Cartel', 'Poster'), c.ent ? bi('Cartel «Sigue nuestra agenda»', '“Follow our events” poster') : bi('Cartel del local', 'Venue poster'),
      '/panel/cartel-local', c.edit && (c.venue || c.ent)],
    // La pegatina de escaparate «Encuéntranos en Klendar» (§4zzz-cartel): la
    // página de la web, con el QR a su ficha. Solo con local (va en el cristal).
    ['sticker', 'en-el-local', 'escaparate', bi('Pegatina', 'Sticker'), bi('Pegatina de escaparate', 'Window sticker'), pegatinaUrl(), c.edit && c.venue],
    ['tv', 'en-el-local', 'tv', bi('Tele', 'TV'), bi('Poner en la tele', 'Show on TV'), '/panel/tele', c.edit],
    ['broadcasts', 'en-el-local', 'live_tv', bi('Partidos', 'Matches'), bi('Partidos que pones', "Matches you're showing"), '/panel/partidos', c.venue && negSugerido(c, 'broadcasts')],
    ['groups', 'en-el-local', 'groups', bi('Grupos', 'Groups'), bi('Grupos y empresas', 'Groups and companies'), '/panel/grupos',
      c.edit && !c.ent && negLleva(c, 'groups', (o) => herrSi(o, 'groups', 'enabled'))],
    ['webWidget', 'en-el-local', 'code', bi('En tu web', 'On your website'), bi('Klendar en tu web', 'Klendar on your website'), 'widget', true],
    // ── Agenda y equipo ──
    // Arriba (§4zzz-pubfacil, parte 3): lo publicado, «Lo que se repite» y el
    // Calendario.
    ['publications', 'publicaciones', 'campaign', bi('Publicaciones', 'Publications'), null, '/panel/publicaciones', true],
    ['series', 'publicaciones', 'event_repeat', bi('Se repite', 'Repeats'), bi('Lo que se repite', 'What repeats'), '/panel/series', true],
    ['calendar', 'publicaciones', 'calendar_month', bi('Calendario', 'Calendar'), null, '/panel/calendario', true],
    ['team', 'agenda-y-equipo', 'group', bi('Equipo', 'Team'), null, '/panel/equipo', c.edit],
    ['promoters', 'agenda-y-equipo', 'badge', 'RRPP', bi('RRPP', 'Promoters'), '/panel/rrpp', c.edit && !c.ent],
    // Las listas de la puerta: el personal siempre (es lo suyo); quien
    // gestiona las tiene en RRPP y en Validar, y aquí solo si tiene RRPP.
    ['door', 'agenda-y-equipo', 'how_to_reg', bi('Listas', 'Lists'), bi('Listas de esta noche', "Tonight's lists"), '/panel/validar?listas=1',
      !c.ent && (!c.edit || herrNum(c.o, 'promoters', 'active') > 0)],
    // ── Cifras, plan y ayuda (el asistente va dentro de Ayuda) ──
    ['report', 'cifras', 'insights', bi('Cifras', 'Stats'), null, '/panel/informe', true],
    // Una entidad no paga cuota: sin plan.
    ['plan', 'cifras', 'receipt_long', bi('Tu plan', 'Your plan'), null, '/panel/plan', c.edit && !c.ent],
    ['help', 'cifras', 'help_outline', bi('Ayuda', 'Help'), bi('Preguntas frecuentes', 'Frequently asked questions'), '/panel/ayuda', true],
  ];
}

/** La pegatina de escaparate de este negocio (en el idioma del panel). */
const pegatinaUrl = () => new URL(`${I18N.web('/cartel/pegatina', '/en/poster/sticker')}/${encodeURIComponent(BIZ.id)}${['es', 'en'].includes(I18N.lang) ? '' : `?lang=${encodeURIComponent(I18N.lang)}`}`, location.href).href;

/** El título de un grupo (los de la app). */
function negTitulo(g, lista, c) {
  return {
    publicaciones: bi('Publicaciones', 'Publications'),
    'tu-ficha': bi('Tu ficha', 'Your page'),
    'que-vuelvan': bi('Que vuelvan', 'Bring them back'),
    // Una entidad no tiene local: ahí solo le quedan la tele y la web.
    'en-el-local': c.ent ? bi('Pantallas y gente', 'Screens and people') : bi('En el local', 'At your venue'),
    'agenda-y-equipo': bi('Agenda y equipo', 'Calendar and team'),
    // Una entidad (y el personal) no ve el plan.
    cifras: lista.some((t) => t[0] === 'plan') ? bi('Cifras, plan y ayuda', 'Numbers, plan and help') : bi('Cifras y ayuda', 'Numbers and help'),
    delicado: bi('Zona delicada · solo el propietario', 'Sensitive · owner only'),
  }[g];
}

/** Los grupos de Negocio para quien mira, en su orden y sin los vacíos:
 * [grupo, título, baldosas]. Uno que se quedaría con una sola baldosa se une
 * al de antes (como la app). Al final, «delicado» (solo el propietario). */
function negGrupos(c = negContexto()) {
  const todas = negHerramientas(c).filter((t) => t[6]);
  const out = [];
  for (const [g] of GRUPOS_NEGOCIO) {
    const lista = todas.filter((t) => t[1] === g);
    if (!lista.length) continue;
    if (lista.length === 1 && out.length) { out[out.length - 1][2].push(lista[0]); continue; }
    out.push([g, null, lista]);
  }
  for (const x of out) x[1] = negTitulo(x[0], x[2], c);
  if (c.owner) out.push(['delicado', negTitulo('delicado', [], c), []]);
  return out;
}

/** **«Otras herramientas»** (Iván, 30-11; §4zzz-buscador de la app): las que
 * no salen en Negocio **solo** porque su tipo de negocio no las trae
 * (`categories.features` en false), en el orden de siempre. Nunca las que no
 * salen por el papel (empleado), por ser entidad o no tener local, o por un
 * interruptor apagado: tampoco saldrían sin mirar el tipo. En cuanto la usa
 * (abre la cola, pone la carta, activa los pedidos…), sale en su grupo. Sin
 * datos aún, nada. Como la app (`otherTools`). */
function negOtras(c = negContexto()) {
  if (!c.o) return [];
  const ya = new Set(negHerramientas(c).filter((t) => t[6]).map((t) => t[0]));
  return negHerramientas({ ...c, cualquierTipo: true }).filter((t) => t[6] && !ya.has(t[0]));
}

// ── «Lo que más usas» (R1 · A-166 · C103) ─────────────────────────────────
/* Como la app (`tool_usage.dart`, §4zzc): cuántas veces abre esta persona
 * cada herramienta de Negocio en este local y la última vez; nada más. Se
 * cuenta en este navegador (`klendar.herr.usos.<cuenta>.<negocio>`: se borra
 * al cerrar sesión, prefijo `klendar.herr.` de assets/cabecera-yo.js) y, con
 * `app_config.tool_usage_account` encendido, también en la cuenta
 * (`merge_tool_usage`: el mayor de cada una, sin sumar), así sale lo mismo en
 * la app y en otro navegador. Sin la migración o apagado, solo aquí. */
const NEG_USOS_MAX = 6;
const NEG_USOS_MIN_BALDOSAS = 15;
let NEG_USOS_CUENTA = null;
const negUsosClave = () => (ME?.id && BIZ?.id ? `klendar.herr.usos.${ME.id}.${BIZ.id}` : null);
function negUsosLee() {
  const k = negUsosClave();
  if (!k) return {};
  try {
    const m = JSON.parse(localStorage.getItem(k) || '{}');
    const out = {};
    for (const [t, v] of Object.entries(m && typeof m === 'object' ? m : {})) {
      if (/^[a-zA-Z]{1,40}$/.test(t) && Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1])) out[t] = [v[0], v[1]];
    }
    return out;
  } catch { return {}; }
}
function negUsosGuarda(m) {
  const k = negUsosClave();
  if (!k) return;
  try { localStorage.setItem(k, JSON.stringify(m)); } catch { /* sin sitio o sin permisos */ }
}
/** Junta lo de este navegador con la cuenta (con el interruptor). */
async function negUsosJunta() {
  const local = negUsosLee();
  const negocio = BIZ?.id;
  let r = null;
  try { r = await rpc('merge_tool_usage', { p_business: negocio, p_usage: local }); } catch { r = null; }
  if (BIZ?.id !== negocio) return local;
  NEG_USOS_CUENTA = r && typeof r === 'object' && !Array.isArray(r) ? negocio : null;
  if (!NEG_USOS_CUENTA) return local;
  const junto = { ...local };
  for (const [t, v] of Object.entries(r)) {
    if (!Array.isArray(v) || !/^[a-zA-Z]{1,40}$/.test(t)) continue;
    const mio = junto[t] || [0, 0];
    junto[t] = [Math.max(Number(v[0]) || 0, mio[0]), Math.max(Number(v[1]) || 0, mio[1])];
  }
  negUsosGuarda(junto);
  return junto;
}
/** Una vez más (al tocar su baldosa). */
function negUsosCuenta(t) {
  if (!/^[a-zA-Z]{1,40}$/.test(t || '')) return;
  const m = negUsosLee();
  m[t] = [((m[t] || [0])[0] || 0) + 1, Date.now()];
  negUsosGuarda(m);
  if (NEG_USOS_CUENTA && NEG_USOS_CUENTA === BIZ?.id) {
    rpc('merge_tool_usage', { p_business: BIZ.id, p_usage: { [t]: m[t] } }).catch(() => {});
  }
}
/** Las típicas de su tipo y papel, mientras no hay uso (`typicalTools`). */
function negTipicas(c) {
  if (c.ent) return ['profileEdit', 'series', 'calendar', 'report', 'tv', 'webWidget', ...(c.staff ? [] : ['team'])];
  if (c.staff) return ['queue', 'capacity', 'orders', 'preorders', 'door', 'stamps', 'passes', 'reviews', 'report', 'viewPublic'];
  if (!c.venue) return ['series', 'calendar', 'promoters', 'message', 'report', 'profileEdit', 'reviews'];
  return ['dailyMenu', 'beforeClosing', 'broadcasts', 'preorders', 'stamps', 'message', 'queue', 'reviews', 'report', 'profileEdit'];
}
/** La fila (`mostUsedTools`): lo que más usa (más veces; a igualdad, lo
 * último) y luego las típicas, hasta 6; con menos de 3, nada. Solo de lo que
 * ya sale en sus grupos, y solo con más de 15 baldosas (con menos ya se ven
 * todas). [titulo, baldosas] o null. */
function negUsosFila(grupos, usos, c) {
  const todas = grupos.filter(([g]) => g !== 'delicado').flatMap(([, , l]) => l);
  if (todas.length <= NEG_USOS_MIN_BALDOSAS) return null;
  const por = new Map(todas.filter((t) => t[0] !== 'help').map((t) => [t[0], t]));
  const usadas = Object.entries(usos).filter(([k, v]) => v[0] > 0 && por.has(k))
    .sort((a, b) => (b[1][0] - a[1][0]) || (b[1][1] - a[1][1])).map(([k]) => k);
  const out = [...usadas];
  for (const k of negTipicas(c)) {
    if (out.length >= NEG_USOS_MAX) break;
    if (!out.includes(k) && por.has(k)) out.push(k);
  }
  if (out.length < 3) return null;
  return [usadas.length ? bi('Lo que más usas', 'What you use most') : bi('Para empezar', 'To get started'),
    out.slice(0, NEG_USOS_MAX).map((k) => por.get(k))];
}

// ── El buscador: «Buscar herramienta: cola, bono, cartel…» ─────────────────
/** Sin tildes y en minúsculas (la «ñ», «n»). */
const negPliega = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Lo escrito, en palabras ya plegadas. */
/** Lo que no dice qué se busca («quiero un bono» busca «bono»; P14 · A-166,
 * C99). La misma lista que la app (`kToolSearchFiller`). */
const NEG_RELLENO = new Set(['quiero', 'querria', 'necesito', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'mi', 'mis', 'para', 'poner', 'hacer', 'como',
  'i', 'want', 'need', 'an', 'the', 'my', 'to', 'how', 'vull', 'necessito', 'els', 'les', 'fer', 'quero', 'unha', 'os', 'as', 'facer', 'nahi', 'dut', 'nire',
  'je', 'veux', 'une', 'le', 'des', 'mon', 'ma', 'faire', 'ich', 'will', 'mochte', 'ein', 'eine', 'einen', 'der', 'die', 'das', 'voglio', 'il', 'lo', 'gli', 'di', 'fare']);
const negTerminos = (q) => {
  const todos = negPliega(q).trim().split(/\s+/).filter(Boolean);
  const utiles = todos.filter((w) => !NEG_RELLENO.has(w));
  return utiles.length ? utiles : todos;
};
/** La palabra y su singular («festivos» → «festivo»), como la app. */
const negFormas = (x) => [x, ...(x.length >= 4 && x.endsWith('s') ? [x.slice(0, -1)] : []), ...(x.length >= 5 && x.endsWith('es') ? [x.slice(0, -2)] : [])];
/** ¿Encaja la herramienta [t] con [terminos]? La misma regla que la app
 * (`toolSearchMatches`): cada palabra escrita, al principio de alguna palabra
 * de sus nombres (el de la baldosa y el completo) o de sus palabras
 * (`NEG_PALABRAS`: su idioma, español e inglés), o, con 3 letras o más,
 * dentro. */
function negEncaja(t, terminos) {
  if (!terminos.length) return false;
  const pal = NEG_PALABRAS[t[0]] || {};
  const pajar = [t[3], t[4]].filter(Boolean).map(negPliega);
  for (const l of new Set([I18N.lang, 'es', 'en'])) pajar.push(...(pal[l] || []));
  const palabras = pajar.flatMap((h) => h.split(/[\s,.:;()«»"\/-]+/)).filter(Boolean);
  return terminos.every((t0) => negFormas(t0).some((x) => palabras.some((w) => w.startsWith(x)) || (x.length >= 3 && pajar.some((h) => h.includes(x)))));
}
/** Lo de Publicar en el buscador de Negocio (§4zzz-pubfacil, parte 3): con
 * sus palabras, solo a quien publica. Como baldosas: [clave, '', icono,
 * nombre, palabras, destino]. */
function negPublicar(c = negContexto()) {
  if (!gestiona() || BIZ.entity?.pending) return [];
  return [
    ...(c.ent ? [] : [['pub-oferta', '', 'local_offer', bi('Publicar una oferta', 'Publish an offer'), 'oferta offer descuento', '/panel/publicaciones/nueva-flash']]),
    ['pub-evento', '', 'event', bi('Publicar un evento', 'Publish an event'), 'evento event concierto', '/panel/publicaciones/nuevo-evento'],
    ['pub-novedad', '', 'post_add', bi('Publicar una novedad', 'Post some news'), 'novedad news post', '/panel/novedades?nueva=1'],
    ['pub-foto', '', 'photo_camera', bi('Publicar desde una foto', 'Publish from a photo'), 'foto photo pizarra cartel', '/panel/publicaciones/nueva-flash?foto=1'],
  ];
}
/** Lo que encuentra [q]: [las de Negocio, las de «Otras herramientas», lo de
 * Publicar]. */
function negBusca(q, c = negContexto()) {
  const terminos = negTerminos(q);
  if (!terminos.length) return null;
  const pub = negPublicar(c).filter((t) => {
    const palabras = negPliega(`${t[3]} ${t[4]} ${bi('Publicar', 'Publish')}`).split(/[\s,.:;()«»"\/-]+/).filter(Boolean);
    return terminos.every((x) => palabras.some((w) => w.startsWith(x)));
  }).map(([k, g, ic, n, , d]) => [k, g, ic, n, null, d]);
  return [
    negGrupos(c).flatMap(([, , lista]) => lista).filter((t) => negEncaja(t, terminos)),
    negOtras(c).filter((t) => negEncaja(t, terminos)),
    pub,
  ];
}
const NEG_OTRAS_LINEA = () => bi('Las que tu tipo de negocio no trae. Puedes usarlas igual.', 'The ones your type of business doesn’t come with. You can still use them.');

/** «Otras herramientas ▾», plegada al final de las baldosas: su línea y qué
 * hay dentro; abierta, las baldosas de siempre. */
function negOtrasHtml(lista) {
  if (!lista.length) return '';
  const nombres = lista.map((t) => t[3]);
  const resumen = nombres.slice(0, 3).join(' · ') + (nombres.length > 3 ? '…' : '');
  return `<details class="bloque neg-otras" id="g-otras">
      <summary><span class="b-tit">${esc(bi('Otras herramientas', 'Other tools'))}</span>
        <span class="b-linea">${esc(NEG_OTRAS_LINEA())}</span><span class="b-res">${esc(resumen)}</span></summary>
      <div class="b-cuerpo"><ul class="neg-tiles baldosas">${lista.map(negBaldosa).join('')}</ul></div></details>`;
}

/** Pinta lo que encuentra el buscador (o lo deja todo como estaba). */
function negPintaBusqueda(v, q) {
  const caja = $('#negResultados', v);
  const todo = $('#negTodo', v);
  const n = $('#negBuscaN', v);
  if (!caja || !todo || !n) return;
  const r = negBusca(q);
  if (!r) {
    caja.hidden = true;
    caja.innerHTML = '';
    todo.hidden = false;
    if (n.textContent) n.textContent = '';
    return;
  }
  const [hay, otras, pub] = r;
  const total = hay.length + otras.length + pub.length;
  const txt = total === 0
    ? bi('Ninguna herramienta con «{q}». Prueba con otra palabra, como «cola», «bono» o «cartel».', 'No tool matches “{q}”. Try another word, like “queue”, “pass” or “poster”.').replace('{q}', q.trim())
    : total === 1 ? bi('1 herramienta', '1 tool') : bi('{n} herramientas', '{n} tools').replace('{n}', fmtNum(total));
  // Solo cambia el texto si cambia (la región viva no repite lo mismo).
  if (n.textContent !== txt) n.textContent = txt;
  caja.innerHTML = `${pub.length ? `<section class="neg-grupo neg-pub-res" aria-labelledby="gt-pub-res"><h2 id="gt-pub-res">${esc(bi('Publicar', 'Publish'))}</h2>
      <ul class="neg-tiles baldosas">${pub.map(negBaldosa).join('')}</ul></section>` : ''}
    ${hay.length ? `<ul class="neg-tiles baldosas">${hay.map(negBaldosa).join('')}</ul>` : ''}
    ${otras.length ? `<section class="neg-grupo neg-otras-res" aria-labelledby="gt-otras-res"><h2 id="gt-otras-res">${esc(bi('Otras herramientas', 'Other tools'))}</h2>
      <p class="muted neg-otras-linea">${esc(NEG_OTRAS_LINEA())}</p>
      <ul class="neg-tiles baldosas">${otras.map(negBaldosa).join('')}</ul></section>` : ''}`;
  caja.hidden = false;
  todo.hidden = true;
  $$('[data-neg="webWidget"]', caja).forEach((b) => { b.onclick = () => negWidget(b); });
}

/** C103: la fila de arriba (o nada). */
const negUsosHtml = (fila) => (fila ? `<section class="neg-grupo neg-usos" id="g-usos" aria-labelledby="gt-usos">
      <h2 id="gt-usos">${esc(fila[0])}</h2>
      <ul class="neg-tiles baldosas">${fila[1].map(negBaldosa).join('')}</ul></section>` : '');

/** Una baldosa: el icono y el nombre corto; el lector lee el completo (que
 * lleva dentro el corto, para quien habla al ordenador: WCAG 2.5.3). La de
 * la ficha pública se abre en otra pestaña y lo dice. */
function negBaldosa([clave, , ic, corto, completo, destino]) {
  const fuera = /^https?:/.test(destino);
  let nombre = completo && completo !== corto
    ? (completo.toLocaleLowerCase(LOC()).includes(corto.toLocaleLowerCase(LOC())) ? completo : `${corto} (${completo})`) : '';
  if (fuera) nombre = `${nombre || corto} (${bi('se abre en otra pestaña', 'opens in a new tab')})`;
  const aria = nombre ? ` aria-label="${esc(nombre)}"` : '';
  const dentro = `${icono(ic)}<span>${esc(corto)}${fuera ? '<span aria-hidden="true"> ↗</span>' : ''}</span>`;
  if (destino === 'widget') return `<li><button type="button" class="neg-tile" data-neg="${clave}"${aria}>${dentro}</button></li>`;
  return `<li><a class="neg-tile" href="${esc(destino)}" data-neg="${clave}"${aria}${fuera ? ' target="_blank" rel="noopener"' : ''}>${dentro}</a></li>`;
}

/** Lo delicado del propietario: descargar los datos y darse de baja (las
 * mismas tarjetas que antes en el resumen parado y en la ficha). */
const negDelicado = (titulo) => `<section class="neg-grupo neg-delicado" id="g-delicado" aria-labelledby="gt-delicado">
    <h2 id="gt-delicado">${esc(titulo)}</h2>
    ${tarjetaDescarga()}
    <div class="card"><h3>Dar de baja el negocio</h3>
      <p class="muted" style="margin:0 0 10px">${esc(esEntidad()
    ? bi('Si dejas Klendar: cerrar hasta nuevo aviso, traspasar la entidad o eliminarla.', 'If you’re leaving Klendar: close until further notice, hand over the organisation or delete it.')
    : bi('Si dejas Klendar: cerrar hasta nuevo aviso, cancelar la suscripción, traspasar el negocio o eliminarlo.', 'If you’re leaving Klendar: close until further notice, cancel the subscription, transfer the business or delete it.'))}</p>
      <a class="btn" href="/panel/baja">Dar de baja el negocio</a></div></section>`;

/** Al final: «Salir del equipo» (quien no es propietario) y, en el móvil,
 * la sesión y «Cerrar sesión» (en el ordenador están abajo del menú). */
const negFinal = (c) => `${c.owner ? '' : `<div class="card neg-salir"><h2>Salir del equipo</h2>
      <p class="muted" style="margin:0 0 10px">Dejarás de ver este panel y de validar sus códigos. Avisaremos al propietario.</p>
      <button class="btn bad ghost" type="button" id="salir-equipo">Salir del equipo</button></div>`}
    <p class="neg-sesion"><span class="muted">${esc(bi('Sesión', 'Logged in as'))}</span> <b translate="no">${esc(ME?.email || ME?.phone || '')}</b>
      <button type="button" class="linkbtn" id="negLogout">${esc(bi('Cerrar sesión', 'Log out'))}</button></p>`;

/** La cabecera: logo, nombre, sellos y dirección y, a quien gestiona,
 * «Completa al X %» (como `BusinessHeaderRow` de la app). */
function negCabecera(b, pct) {
  const letra = String(BIZ.name || '?').trim().charAt(0).toLocaleUpperCase(LOC());
  const logo = b?.logo_url && window.KFotos?.mini
    ? `<img class="neg-logo" src="${esc(KFotos.mini(b.logo_url))}" alt="" width="56" height="56" loading="lazy">`
    : b?.logo_url ? `<img class="neg-logo" src="${esc(b.logo_url)}" alt="" width="56" height="56" loading="lazy">`
      // Sin logo, el hueco de siempre (§4zzz-sinfoto): el icono de su tipo de negocio.
      : window.KlendarSinFoto ? KlendarSinFoto.html({ categoria: b?.category_id ?? BIZ.category_id, nombre: BIZ.name, clase: 'neg-logo' })
        : `<span class="neg-logo neg-letra" aria-hidden="true">${esc(letra)}</span>`;
  const donde = [b?.address, b?.city].filter(Boolean).join(', ');
  return `<div class="neg-cab">${logo}<div class="neg-cab-t">
      <p class="neg-nombre"><b translate="no">${esc(BIZ.name)}</b>${BIZ.entity?.kind ? ` <span class="tag badge-entidad">${icono('entidad')} ${esc(entSello(BIZ.entity.kind))}</span>` : ''}
        <span class="tag st-${esc(BIZ.verification_status)}">${esc(BIZ_LABELS[BIZ.verification_status] || BIZ.verification_status)}</span></p>
      ${donde ? `<p class="muted neg-donde" translate="no">${esc(donde)}</p>` : ''}
      ${pct != null && pct < 100 ? `<a class="link" href="/panel/ficha">${esc(bi(`Completa al ${pct} %`, `${pct}% complete`))}</a>` : ''}
    </div></div>`;
}

/** «Klendar en tu web»: la línea para pegar, «Copiar» y «Ver cómo queda»
 * (antes, una tarjeta de «Más herramientas»; en la app, una hoja). */
function negWidget(boton) {
  const d = $('#modal');
  // En el idioma del panel (P17, A-205): el recuadro sale en ese idioma.
  const lang = /^(es|en|ca|gl|eu|fr|de|it)$/.test(I18N.lang || '') ? I18N.lang : 'es';
  const codigo = `<script src="${APP_URL}/widget.js" data-klendar="${BIZ.id}" data-lang="${lang}"></script>`;
  d.innerHTML = `<form method="dialog"><h2>${esc(bi('Klendar en tu web', 'Klendar on your website'))}</h2>
    <p class="muted" style="margin:0">${esc(bi('Pega esta línea en tu web y saldrá lo que tienes publicado. Se actualiza sola.', 'Paste this line on your website and what you’ve published will show there. It updates itself.'))}</p>
    <pre class="code" style="margin:10px 0 0">${esc(codigo)}</pre>
    <div class="foot"><a class="btn ghost" href="${esc(`${APP_URL}/widget/${BIZ.id}?lang=${lang}`)}" target="_blank" rel="noopener">${esc(bi('Ver cómo queda', 'See how it looks'))}<span class="sr-only"> (${esc(bi('se abre en otra pestaña', 'opens in a new tab'))})</span></a>
      <button type="button" class="btn" data-copiar>${esc(bi('Copiar', 'Copy'))}</button>
      <button type="button" class="btn primary" data-cancel>${esc(bi('Cerrar', 'Close'))}</button></div></form>`;
  const cerrar = () => { d.close(); boton?.focus(); };
  $('[data-cancel]', d).onclick = cerrar;
  d.oncancel = (e) => { e.preventDefault(); cerrar(); };
  $('[data-copiar]', d).onclick = async () => {
    try { await navigator.clipboard.writeText(codigo); } catch { toast(bi('No se ha podido copiar', "Couldn't copy"), true); return; }
    toast(bi('Código copiado', 'Code copied'));
  };
  d.showModal();
}

/** Baja al grupo de `/panel/negocio/<grupo>` (el submenú de la izquierda). */
function negBajaA(v, grupo) {
  const sec = grupo && $(`#g-${CSS.escape(grupo)}`, v);
  if (!sec) return;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  sec.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
  const h = $('h2', sec);
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

/** «Primeros pasos» (recién dado de alta o sin nada publicado), como en la
 * app, que lo pone arriba de Negocio: la primera oferta, que se repite sola,
 * y lo que le falta a la ficha. Antes estaba en el resumen. */
async function negPrimeros(ficha, cuentas) {
  if (!gestiona() || BIZ.verification_status === 'rejected' || BIZ.entity?.pending
    || (esEntidad() && BIZ.verification_status !== 'verified') || !ficha) return { html: '', lista: [] };
  const sinNada = cuentas?.publicadas != null ? cuentas.publicadas === 0 : !(cuentas?.total);
  const faltan = fichaFaltan(ficha);
  const reciente = ficha.created_at && Date.now() - new Date(ficha.created_at).getTime() < 30 * 86400e3;
  if (!(sinNada || (reciente && faltan.some((f) => !f.hecho)))) return { html: '', lista: [] };
  const sinLocal = esOrganizador() || esEntidad();
  const sug = sinNada && !sinLocal ? await sugerenciasDelNegocio() : [];
  const paso = (hecho, titulo, pista, href) => `<a class="paso${hecho ? ' hecho' : ''}" ${hecho ? '' : `href="${href}"`}>
      <span class="n">${hecho ? ms('check') : ''}</span><span><b>${titulo}</b>${pista && !hecho ? `<small>${pista}</small>` : ''}</span>${hecho ? '' : ms('chevron_right')}</a>`;
  const html = `<div class="card primeros"><h2>${sug.length ? 'Primeros pasos' : 'Completa tu ficha'}</h2>
      ${sug.length ? `<h3 class="sug-titulo">Tu primera oferta, que se repite sola</h3>
      <p class="muted" style="margin:0 0 4px">Elige una y ajusta el precio o los días: sale sola cada semana a su hora.</p>
      ${sugLista(sug)}
      <p style="margin:2px 0 10px"><a class="link" href="/panel/publicaciones/nueva-flash?idea=1">Prefiero escribir otra</a></p>
      <h3 class="sug-titulo">Completa tu ficha</h3>` : ''}
      <p class="muted" style="margin:0 0 8px">Nada de esto frena tu alta: hazlo ahora o cuando quieras.</p>
      ${sinLocal && sinNada ? (esEntidad()
    ? paso(false, 'Publica tu primer evento', 'Con su fecha y su sitio: cada evento lleva el suyo.', '/panel/publicaciones/nuevo-evento')
    : paso(false, 'Publica tu primera oferta', 'Te la dejamos casi hecha: cambia el precio y la hora.', '/panel/publicaciones/nueva-flash?idea=1')) : ''}
      ${faltan.map((f) => paso(f.hecho, f.titulo, '', f.href)).join('')}
    </div>`;
  return { html, lista: sug };
}

/** Negocio con el negocio parado (bloqueado o en pausa): el aviso, «Tu plan»
 * y la ayuda, lo delicado y «Salir del equipo» (antes, en el resumen). */
function negParado(v, c) {
  const tiles = negHerramientas(c).filter((t) => t[6] && ['plan', 'help'].includes(t[0]));
  v.innerHTML = `<div class="page-head"><h1>${esc(nombreSeccion(SECCIONES[3])[1])}</h1></div>
    ${avisoParado(cobro())}
    <section class="neg-grupo" id="g-cifras" aria-labelledby="gt-cifras"><h2 id="gt-cifras">${esc(negTitulo('cifras', tiles, c))}</h2>
      <ul class="neg-tiles baldosas">${tiles.map(negBaldosa).join('')}</ul></section>
    ${c.owner ? negDelicado(negTitulo('delicado', [], c)) : ''}
    ${negFinal(c)}`;
  activaParado(v);
  negActiva(v);
}

/** Los botones de Negocio: «Klendar en tu web», «Salir del equipo» y
 * «Cerrar sesión». */
function negActiva(v) {
  activaDescarga(v);
  $$('[data-neg="webWidget"]', v).forEach((b) => { b.onclick = () => negWidget(b); });
  const salir = $('#salir-equipo', v);
  if (salir) {
    salir.onclick = async () => {
      if (salir.disabled) return;
      salir.disabled = true;
      try { await salirDelEquipo(); } catch (e) { toast(e.message, true); }
      salir.disabled = false;
    };
  }
  const fuera = $('#negLogout', v);
  if (fuera) fuera.onclick = (e) => $('#logout').onclick(e);
}

PAGES.negocio = async (v, grupo) => {
  if (bloqueado()) return negParado(v, negContexto());
  const negocio = BIZ.id;
  if (NEG_BUSQUEDA_DE !== negocio) { NEG_BUSQUEDA = ''; NEG_BUSQUEDA_DE = negocio; }
  const edit = gestiona();
  // Todo a la vez: el estado de las herramientas, el interruptor de los
  // sorteos y, a quien gestiona, lo de la ficha («Completa al X %» y
  // «Primeros pasos»); al personal, solo el logo y la dirección.
  const [o, sorteos, fichaR, carta, enlaces, cuentas] = await Promise.all([
    herrEstado(),
    typeof sorteosEnPanel === 'function' ? sorteosEnPanel().catch(() => false) : false,
    sb.from('businesses').select(edit
      ? 'logo_url, cover_image_url, gallery, description, opening_hours, phone, website, contact_email, social_links, amenities, menu_url, menu_images, address, city, created_at, category_id'
      : 'logo_url, address, city, category_id').eq('id', negocio).maybeSingle().then((r) => r.data || null, () => null),
    edit ? rpc('business_menu', { p_business: negocio }).catch(() => null) : null,
    edit ? rpc('business_links', { p_id: negocio }).catch(() => null) : null,
    edit ? rpc('my_business_offer_counts', { p_business: negocio }).catch(() => null) : null,
  ]);
  // C103: «Lo que más usas», junto con la cuenta (sin esperar a pintar).
  const usosYa = negUsosLee();
  if (BIZ?.id !== negocio) return;
  // P17 (A-192/A-203): también apagados si hay algo que gestionar; no a los de
  // salud (salvo veterinarios).
  NEG_SORTEOS = typeof sorteosMostrar === 'function' ? sorteosMostrar(o, sorteos === true) : sorteos === true;
  const ficha = fichaR;
  if (ficha && ficha.category_id !== undefined) BIZ.category_id = ficha.category_id ?? null;
  let pct = null;
  if (edit && ficha && typeof fichaCompleta === 'function') {
    ficha.menu_files = Array.isArray(enlaces?.menu_files) ? enlaces.menu_files : null;
    pct = fichaCompleta(ficha, { sitio: Array.isArray(ficha.amenities) ? ficha.amenities : [], carta: carta || [] });
  }
  const c = negContexto();
  // Sin el estado de las herramientas (ni de ahora ni guardado), lo que
  // depende de él no sale; se dice y se puede volver a probar.
  const sinEstado = !o && !c.o;
  const grupos = negGrupos(c);
  const otras = negOtras(c);
  const primeros = await negPrimeros(ficha, cuentas).catch(() => ({ html: '', lista: [] }));
  if (BIZ?.id !== negocio) return;
  const pintaGrupo = ([g, titulo, lista]) => (g === 'delicado' ? ''
    : `<section class="neg-grupo" id="g-${g}" aria-labelledby="gt-${g}"><h2 id="gt-${g}">${esc(titulo)}</h2>
      <ul class="neg-tiles baldosas">${lista.map(negBaldosa).join('')}</ul></section>`);
  const delicado = grupos.find(([g]) => g === 'delicado');
  // Lo escrito se queda al volver de una herramienta (mientras dura la página).
  const q = NEG_BUSQUEDA;
  v.innerHTML = `
    <div class="page-head"><h1>${esc(nombreSeccion(SECCIONES[3])[1])}</h1></div>
    ${negCabecera(ficha, pct)}
    <div class="neg-buscar" role="search">
      <label class="sr-only" for="negBusca">${esc(bi('Buscar herramienta', 'Search tools'))}</label>
      <input type="search" id="negBusca" value="${esc(q)}" placeholder="${esc(bi('Buscar herramienta: cola, bono, cartel…', 'Search tools: queue, pass, poster…'))}"
        maxlength="60" autocomplete="off" spellcheck="false" enterkeyhint="search">
    </div>
    <p class="muted neg-busca-n" id="negBuscaN" role="status" aria-live="polite"></p>
    <div id="negResultados" class="neg-resultados" hidden></div>
    <div id="negTodo">
    ${sinEstado ? `<div class="help">${esc(bi('Algunas herramientas no se han podido cargar.', 'Some tools couldn’t be loaded.'))}
      <button type="button" class="linkbtn" data-neg-otra>${esc(I18N.t('Reintentar'))}</button></div>` : ''}
    ${primeros.html}
    <div id="negUsos">${negUsosHtml(negUsosFila(grupos, usosYa, c))}</div>
    ${grupos.map(pintaGrupo).join('')}
    ${negOtrasHtml(otras)}
    ${delicado ? negDelicado(delicado[1]) : ''}
    ${negFinal(c)}
    </div>`;
  negActiva(v);
  // C103: cada baldosa tocada cuenta (también las del buscador).
  for (const zona of [$('#negTodo', v), $('#negResultados', v)]) {
    zona?.addEventListener('click', (e) => {
      const t = e.target.closest?.('.neg-tile[data-neg]');
      if (t) negUsosCuenta(t.dataset.neg);
    });
  }
  negUsosJunta().then((junto) => {
    const caja = $('#negUsos', v);
    if (caja && BIZ?.id === negocio && JSON.stringify(junto) !== JSON.stringify(usosYa)) {
      caja.innerHTML = negUsosHtml(negUsosFila(grupos, junto, c));
      $$('[data-neg="webWidget"]', caja).forEach((b) => { b.onclick = () => negWidget(b); });
    }
  });
  const busca = $('#negBusca', v);
  busca.addEventListener('input', () => { NEG_BUSQUEDA = busca.value; negPintaBusqueda(v, busca.value); });
  // Intro: cierra el teclado del móvil (lo encontrado ya está debajo).
  busca.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); busca.blur(); } });
  if (q) negPintaBusqueda(v, q);
  sugActiva(v, primeros.lista, () => route());
  const otra = $('[data-neg-otra]', v);
  if (otra) otra.onclick = () => route();
  // El submenú depende de lo que ha llegado ahora.
  renderNav('negocio');
  if (grupo) requestAnimationFrame(() => negBajaA(v, grupo));
};
