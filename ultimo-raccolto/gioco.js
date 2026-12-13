// Ultimo raccolto — avvio e orchestrazione.
//
// Questo modulo possiede il DOM e mette in comunicazione le parti; la logica
// di gioco vive altrove. È la stessa divisione che regge le altre
// applicazioni del sito: un modulo che sa di interfaccia e moduli che non ne
// sanno nulla.

import * as schermo from "./motore/schermo.js";
import * as ciclo from "./motore/ciclo.js";
import * as comandi from "./motore/comandi.js";
import * as oscurita from "./motore/oscurita.js";
import * as scheggie from "./motore/scheggie.js";
import * as suono from "./motore/suono.js";
import { impronta } from "./motore/casuale.js";
import * as mappa from "./mondo/mappa.js";
import * as modifiche from "./mondo/modifiche.js";
import * as entita from "./entita/entita.js";
import * as giocatore from "./entita/giocatore.js";
import * as infetto from "./entita/infetto.js";
import * as urti from "./entita/urti.js";
import * as tempo from "./regole/tempo.js";
import * as riposo from "./regole/riposo.js";
import * as bisogni from "./regole/bisogni.js";
import * as salute from "./regole/salute.js";
import * as freddo from "./regole/freddo.js";
import * as fiamma from "./regole/fiamma.js";
import * as addosso from "./regole/addosso.js";
import * as fauna from "./regole/fauna.js";
import * as polli from "./regole/polli.js";
import * as infetti from "./regole/infetti.js";
import * as riparo from "./regole/riparo.js";
import * as chiasso from "./regole/chiasso.js";
import * as udito from "./regole/udito.js";
import * as contenitori from "./regole/contenitori.js";
import * as orto from "./regole/orto.js";
import * as stagioni from "./regole/stagioni.js";
import * as salvataggio from "./regole/salvataggio.js";
import * as simulazione from "./regole/simulazione.js";
// Questi due non li usa il ciclo di gioco — se ne occupa simulazione.js — ma
// li espone la maniglia del collaudo in fondo al file. Sono rimasti elencati
// lì senza essere importati da M7.5.1 in poi, e il risultato era che aprire il
// gioco con ?diagnostica lanciava un ReferenceError e la maniglia non nasceva:
// il gioco si vedeva bene e nessuna prova dai tasti veri poteva più girare.
import * as decadimento from "./regole/decadimento.js";
import * as ricrescita from "./regole/ricrescita.js";
import * as pesca from "./regole/pesca.js";
import * as acqua from "./regole/acqua.js";
import * as meteo from "./regole/meteo.js";
import * as luna from "./regole/luna.js";
import * as cielo from "./regole/cielo.js";
import * as atmosfera from "./arte/atmosfera.js";
import * as effetti from "./arte/effetti.js";
import { TERRENO, OGGETTO } from "./mondo/generazione.js";
import * as sincronia from "./regole/sincronia.js";
import { tavolozzaDi, tavolozzaBagnataDi } from "./arte/tavolozza.js";
import { FIORI } from "./arte/sprite-fiori.js";
// Le voci una per una e non tutto il modulo: qui dentro "voci" è già la
// lista delle caselle di salvataggio, e due significati per la stessa parola
// nello stesso file sono l'errore che si scopre tardi.
import {
  colpoDi, MORSO, COLPO_A_SEGNO, CADUTO, ZAPPA, SEMINA, ACQUA, SORSO, MANGIA,
  BENDA, POSA, SCELTA, FATTO, NEGATO, PRESO, GELO, MORTE, COPERCHIO, ROTTURA, TUONO, CAMPANA,
} from "./arte/voci.js";
import * as inventario from "./regole/inventario.js";
import * as azioni from "./regole/azioni.js";
import { fai, impara, visibili as ricetteVisibili } from "./regole/ricette.js";
import { nomeDi, CATALOGO } from "./regole/oggetti.js";
import * as hud from "./interfaccia/hud.js";
import * as minimappa from "./interfaccia/minimappa.js";
import * as mappaGrande from "./interfaccia/mappa.js";
import * as tinte from "./interfaccia/tinte.js";
import * as esplorato from "./regole/esplorato.js";
import * as fasce from "./regole/fasce.js";
import * as diario from "./regole/diario.js";
import * as granoAntico from "./regole/granoAntico.js";
import * as bivacchi from "./regole/bivacchi.js";

const { TASSELLO } = schermo;

// La versione si vede nella schermata di apertura e nella diagnostica. Serve
// a rispondere alla domanda "sto giocando l'ultima versione?", che senza un
// numero a schermo non ha risposta: una copia vecchia rimasta nella cache del
// browser è identica a un aggiornamento mai pubblicato.
const VERSIONE = "M7.18.72";

// Il numero però sta in questo file soltanto, e da solo non bastava: in
// M7.15.7 lo schermo diceva la versione nuova mentre mondo/mappa.js arrivava
// ancora dalla cache, vecchio. Da allora index.html chiede ogni modulo con
// "?v=" e la versione, così una pagina nuova non può mescolare file vecchi.
//
// Resta un caso, e si riconosce da qui: una pagina vecchia che ha avuto
// questo file nuovo. Allora i due numeri non coincidono, e lo schermo lo dice
// invece di mostrare una versione che il resto dei moduli non è detto abbia.
const VERSIONE_PAGINA = new URL(import.meta.url).searchParams.get("v");
const VERSIONE_MOSTRATA = VERSIONE_PAGINA !== null && VERSIONE_PAGINA !== VERSIONE
  ? `${VERSIONE} INCOMPLETA, RICARICA FRA POCO`
  : VERSIONE;

// --- elementi -------------------------------------------------------------

const quadro = document.getElementById("quadro");
const diagnostica = document.getElementById("diagnostica");

// --- stato ----------------------------------------------------------------

const parametri = new URLSearchParams(location.search);
// Il seme sta nell'indirizzo: una valle che piace si condivide copiando l'URL,
// e la stessa valle si riapre identica domani.
const SEME = parametri.get("seme") || "valle-1";
// La modalità esplora (M7.18.62): stanchezza, fame, sete e salute restano
// piene, per girare la mappa senza fermarsi. È un attrezzo per provare il
// gioco come ?ora e ?giorno, non una regola: senza il parametro non esiste.
const ESPLORA = parametri.has("esplora");
if (ESPLORA) {
  bisogni.impostaSemprePieni(true);
  salute.impostaIntoccabile(true);
}

let eroe = null;
let casellaScelta = 0;
let ricetteAperte = false;
// La lista dei comandi aperta con H in partita (M7.18.24).
let comandiAperti = false;
// Il diario (M7.18.64): aperto, e da quale voce comincia la pagina.
let diarioAperto = false;
let diarioInizio = 0;
// La schermata del grano antico tornato (M7.18.70): aperta una volta sola,
// alla prima spiga raccolta, e chiusa con la barra.
let granoAnticoAperto = false;
let ricettaScelta = 0;
// Se c'è un banco a portata, chiesto una volta all'apertura del pannello e non
// a ogni fotogramma. Si può: con il pannello aperto il mondo è fermo e il
// superstite non si muove, quindi la risposta non può cambiare mentre lo si
// guarda — e chiederla a ogni fotogramma vorrebbe dire quarantanove tasselli
// di mondo generati sessanta volte al secondo per sapere una cosa sola.
let alBanco = false;
// Lo stesso per il fuoco, che da M7.17 serve alla zuppa.
let alFuoco = false;
let azioneCorrente = null;
let smontaggioCorrente = null;
let messaggio = null;
// Le notizie in fila (M7.18.72): quelle che aspettano lo schermo libero per
// essere dette, una alla volta. Fino a qui la mattina se ne annunciava una e
// le altre si contavano — "e altre due notizie: N per il diario" — e chi non
// apriva il diario non le leggeva mai. Adesso passano tutte, una dopo
// l'altra; il diario resta per rileggerle.
const inFila = [];
// Il cartellino sopra lo zaino (M7.18.69): cosa si ha in mano e a cosa
// serve, per qualche secondo dopo averla scelta.
let cartellino = null;
let inManoPrima = null;
const DURATA_CARTELLINO = 3.5;
// La scritta dei mulini del selvatico, al posto di quella di tutti i mulini.
const ISCRIZIONE_DEL_GRANO = "«Il grano dei padri, per chi è venuto fin qui.»";
// Il giorno di canicola già annunciato (M7.18.42). La canicola è uno stato e
// non un fatto della notte: senza segnarla si riannuncerebbe a ogni
// fotogramma, coprendo per tutto il giorno ogni altro messaggio.
let canicolaDetta = null;
let avvisoRisveglio = null;
let luogoAttuale = null;
// La fascia di distanza già annunciata (M7.18.61). null dove l'eroe viene
// messo al mondo — partita nuova, caricamento, superstite nuovo — e lì la si
// prende in silenzio: l'annuncio è per chi passa un confine camminando.
let fasciaAttuale = null;
// La schermata iniziale, o null quando si gioca. Sono tre passi di uno stesso
// ingresso: "titolo" sceglie fra partita nuova e partita salvata, "stagione" e
// "giorno" scelgono da che punto dell'anno comincia quella nuova.
let iniziale = "titolo";
// La riga accesa della schermata iniziale in cui si è. Una sola, perché si
// guarda una schermata alla volta; la stagione scelta invece si ricorda,
// così tornando indietro dal giorno si ritrova quella di prima.
let rigaIniziale = 0;
let stagioneIniziale = 0;
// Il pannello delle partite aperto dal titolo e non da una partita in corso.
// Non è lo stesso pannello: dal titolo non c'è niente da salvare, e mandare in
// rete o su file una partita che non è ancora cominciata vorrebbe dire
// sovrascrivere quella vera con una valle vuota.
let caricaDalTitolo = false;
let minimappaVisibile = true;
// La mappa grande è modale come le ricette e la partita: il mondo non avanza
// mentre la si guarda. Un mondo che tira avanti dietro una schermata a tutto
// campo sarebbe una notte che ti arriva addosso mentre cerchi la strada.
let mappaAperta = false;
// La cassa davanti a cui si sta, o null. Il tassello e non il contenuto: il
// contenuto vive nelle modifiche, e tenerne qui una copia vorrebbe dire due
// verità che si allontanano.
let cassaAperta = null;
// Un cursore solo per venti caselle, dodici di cassa e otto di zaino. Per chi
// guarda sono una griglia sola di quattro per cinque, e lo sono anche qui: la
// riga è l'indice diviso quattro, e la terza riga è il confine.
let cassaScelta = 0;

let partitaAperta = false;
let slotScelto = 0;
const MODI_PARTITA = ["carica", "salva", "rete"];
let modoPartita = "salva";
// Cosa c'è in rete, chiesto quando si entra nel modo rete: "attesa" mentre la
// risposta non è arrivata, null se non si raggiunge, altrimenti quello che
// c'è. Il disegno è sincrono e la rete no, quindi il disegno legge questa.
let nuvola = "attesa";
let scrittaInCorso = null;
// L'ultimo giorno di cui si è già scritta l'alba. Senza, ogni fotogramma dopo
// le sette riscriverebbe il salvataggio automatico.
let albaScritta = 0;
// La causa della morte, o null da vivi. È lo stato più esclusivo del gioco:
// finché c'è, il mondo non avanza e nessun altro tasto risponde.
let mortoDi = null;
// Dove è rimasto il corpo, o null se non c'è stato posto. Serve alla
// schermata della morte, che deve dire se c'è qualcosa da andare a
// riprendere: è l'unica differenza fra un lutto e una spedizione.
let corpo = null;
// Che freddo si sta prendendo adesso — "gelo", "bagnato" o niente. Calcolato
// una volta per passo e riusato dal disegno: la regola non si interroga due
// volte per fotogramma. Era un sì/no finché i freddi erano uno solo.
let gelando = null;
// Quanto resta del lampo rosso di un morso preso. Sta qui e non nelle regole
// perché è puro racconto: la ferita l'ha già applicata chi mordeva.
let lampoDanno = 0;
const DURATA_LAMPO = 0.45;

const lumi = [];

// Quanto e per quanto trema ciò che si colpisce. Due pixel per meno di un
// quinto di secondo: di più sembrerebbe un terremoto, di meno non si vedrebbe.
const DURATA_TREMOLIO = 0.18;
const AMPIEZZA_TREMOLIO = 2;
// Uno solo, perché si colpisce una cosa per volta.
let colpito = null;

function cosaInMano() {
  return inventario.contenuto()[casellaScelta]?.cosa ?? null;
}

// "sotto" è una seconda riga, più tenue: l'iscrizione di un luogo unico
// (M7.18.56). Un messaggio con due righe resta di più, perché si legge.
function annuncia(testo, colore, sotto = null) {
  messaggio = { testo: testo.toUpperCase(), colore, vita: 1, sotto: sotto?.toUpperCase() ?? null, durata: sotto ? 6 : 2.2 };
}

// Quello che si dice imparando una cosa. Il piccone (M7.18.56.1) si impara
// vedendolo fatto; il ferro (M7.18.72) trovandone il primo pezzo, e non è una
// ricetta ma quattro, quindi lo si dice per quello che apre. Va anche nel
// diario, in una riga sola: è una regola nuova, e una regola si deve poter
// ritrovare.
function scopertaDi(cosa) {
  if (cosa === "rottami") {
    return { testo: "hai trovato il ferro", colore: "#f0c95a", sotto: "al banco, col fuoco acceso, diventa attrezzi",
      diario: "hai trovato il ferro: al banco, col fuoco acceso, diventa attrezzi" };
  }
  return { testo: `hai imparato a fare: ${nomeDi(cosa)}`, colore: "#f0c95a", sotto: "si costruisce al banco",
    diario: `hai imparato a fare: ${nomeDi(cosa)}, al banco` };
}

// Chiudere la schermata iniziale accende anche il suono.
//
// Un browser non fa partire l'audio finché chi guarda non ha toccato niente, e
// di solito quella regola si paga con un cartello "clicca per attivare
// l'audio". Qui il gesto c'era già — la partita comincia con un tasto — quindi
// il tasto che la comincia è anche il gesto che accende le casse, e di
// cartelli non ne serve nessuno.
//
// Questa chiamata però non basta da sola, e sotto, accanto al tasto della
// diagnostica, c'è il perché: qui siamo dentro un fotogramma, non dentro il
// gestore del tasto. Resta perché è il posto in cui la decisione si legge —
// "il suono comincia quando comincia la partita" — ed è innocua: accendere un
// contesto già acceso non fa niente.
function chiudiLIniziale() {
  iniziale = null;
  caricaDalTitolo = false;
  suono.sblocca();
}

// Il giorno da cui si comincia, messo subito e non alla conferma: mentre si
// scorre fra le stagioni la valle dietro il menu si veste di quella accesa, e
// si vede la neve prima di scegliere l'inverno. Il mondo è fermo, quindi
// cambiare giorno qui non attraversa nessuna mezzanotte: è lo stesso salto di
// "?giorno=" nell'indirizzo, fatto dopo invece che prima.
function provaIlGiorno(giorno) {
  tempo.impostaGiorno(giorno);
  // L'alba di oggi conta come già passata se lo è, per la stessa ragione
  // dell'avvio: nessun salvataggio automatico prima di aver mosso un passo.
  albaScritta = tempo.oraCorrente() >= tempo.ALBA_PIENA ? giorno : giorno - 1;
  vestiLaValle();
}

// Una partita nuova, dal giorno scelto. La valle, il superstite e lo zaino
// sono già quelli di una partita nuova — la pagina si apre così — quindi
// cominciarla vuol dire soltanto fissare il giorno e togliere il menu.
//
// E le piante degli orti abbandonati si estraggono qui (M7.18.37): ogni
// partita nuova ha i suoi orti, e un superstite nuovo dopo una morte no — è
// la stessa partita. Con crypto e non con Math.random, che in questo gioco
// non esiste; "?orti=" nell'indirizzo lo fissa, per rifare una partita uguale.
function avviaNuovaPartita(giorno) {
  // Il tempo di una partita nuova non è ancora successo (M7.18.59): quello
  // tirato mentre il titolo era aperto non conta.
  meteo.dimenticaIlTempo();
  // Né notizie in fila (M7.18.72): erano di quella di prima.
  inFila.length = 0;
  // E il diario è di un'altra valle (M7.18.64), come la leggenda del grano
  // antico (M7.18.70), che a una partita nuova va raccontata da capo.
  diario.reimposta();
  granoAntico.reimposta();
  // E nessun fuoco lontano acceso (M7.18.71): quello della partita di prima
  // era in un'altra valle.
  bivacchi.reimposta();
  mappa.impostaOrti(parametri.has("orti") ? Number(parametri.get("orti")) : estraiOrti());
  provaIlGiorno(giorno);
  chiudiLIniziale();
}

function estraiOrti() {
  const numero = new Uint32Array(1);
  globalThis.crypto.getRandomValues(numero);
  return numero[0];
}

// --- la morte -------------------------------------------------------------

// Il mondo non avanza quando c'è una schermata davanti. La morte è una di
// quelle, ed è la ragione per cui questa domanda è diventata una funzione
// invece di restare tre condizioni ricopiate in tre punti: la quarta sarebbe
// stata la prima a essere dimenticata da qualche parte.
function mondoFermo() {
  return ricetteAperte || comandiAperti || diarioAperto || granoAnticoAperto || iniziale !== null || partitaAperta || mappaAperta
    || cassaAperta !== null || mortoDi !== null;
}

// Si cade. Il corpo resta dove sei caduto con tutto quello che portavi, e la
// valle non cambia di una virgola: è l'altra metà del patto scritta nel
// README dal primo giorno, e senza di essa morire sarebbe la fine della
// partita invece della fine di un superstite.
function muori(causa) {
  mortoDi = causa;
  diario.scrivi(`sei morto ${salute.CAUSE[causa] ?? ""}`.trim(), "#c0705f");
  suono.suona(MORTE);
  corpo = azioni.lasciaIlCadavere(eroe, tempo.giornoCorrente());
  // Niente messaggio di passaggio: ce n'è una schermata intera che lo dice, e
  // un messaggio che svanisce dietro di essa sarebbe rumore.
  messaggio = null;
  inFila.length = 0;
  ricetteAperte = false;
  comandiAperti = false;
  diarioAperto = false;
  partitaAperta = false;
  // La cassa si chiude senza far rumore: il coperchio è un gesto, e morire non
  // è un gesto.
  cassaAperta = null;
}

// Dove comincia un superstite: dentro la fattoria.
//
// Fin qui era "il primo tassello calpestabile a spirale attorno all'origine",
// che è una definizione onesta di un posto che non esiste. Adesso un posto
// c'è, e il punto di partenza è quello — il cortile, che è terra battuta e
// libera. La spirale resta perché serve lo stesso: dice di non svegliarsi
// dentro un muro.
//
// Se in questa valle non c'è stato posto per una fattoria — il terreno decide,
// e un'origine in mezzo a un lago capita — si torna a com'era. Meglio
// cominciare in un prato che non cominciare.
function doveSiComincia() {
  const fattoria = mappa.laFattoria();
  return giocatore.puntoDiPartenza(fattoria?.tx ?? 0, fattoria?.ty ?? 0);
}

// Un superstite nuovo nella stessa valle. Non si ricomincia: l'orologio, il
// calendario, l'orto e tutto quello che hai costruito continuano da dove
// erano. Quello che riparte è il corpo — pieno, a mani vuote, e al punto di
// partenza, che è lontano da dove sei morto quanto ti eri allontanato.
function nuovoSuperstite() {
  salute.reimposta();
  meteo.reimposta();
  bisogni.reimposta();
  chiasso.reimposta();
  udito.reimposta();
  gelando = null;
  lampoDanno = 0;

  // Prima di svuotare le entità, così il conto di chi inseguiva torna a zero
  // insieme a loro: senza, l'esclamativo resterebbe acceso per un fotogramma
  // addosso a un superstite che non esisteva ancora.
  infetti.svuota();
  fiamma.reimposta();
  addosso.reimposta();
  // Anche il riparo: la stanza in cui si stava non è la stanza in cui ci si
  // risveglia, e tenersela vorrebbe dire un superstite nuovo che non gela in
  // mezzo a un prato.
  riparo.reimposta();
  luogoAttuale = null;
  fasciaAttuale = null;
  entita.svuota();
  const partenza = doveSiComincia();
  eroe = entita.aggiungi(giocatore.crea(partenza.px, partenza.py));
  schermo.centraSu(eroe.px, eroe.py);

  casellaScelta = 0;
  cassaAperta = null;
  cassaScelta = 0;
  colpito = null;
  lumi.length = 0;
  minimappa.dimentica();
  minimappa.aggiorna(eroe);

  // Letto prima di azzerarlo: il messaggio che serve è diverso a seconda che
  // ci sia o no qualcosa da andare a riprendere.
  const cera = corpo !== null;
  mortoDi = null;
  corpo = null;
  mappaAperta = false;
  // La mappa non si perde morendo: è quello che ha visto il superstite di
  // prima, ma è anche l'unica cosa che il nuovo ha per ritrovarne il corpo.
  annuncia(cera ? "riprenditi quello che era tuo" : "un nuovo superstite", "#9ec97e");
}

// --- le stagioni ----------------------------------------------------------

// Quale stagione sta indossando la valle adesso. Serve a fare il lavoro una
// volta sola: rivestirla significa buttare via tutti i settori cotti, e farlo
// a ogni fotogramma sarebbe un modo creativo di non disegnare mai niente.
let stagioneVestita = null;

// Scritte a mano invece che composte: in italiano l'articolo e il participio
// cambiano con il genere, e una regola che li indovini costerebbe più di
// quattro righe scritte giuste.
const ARRIVO = {
  estate: "è arrivata l'estate",
  // L'autunno è l'unica stagione che annuncia anche la prossima, e non è un
  // vezzo: da questa tappa l'inverno non dà quasi niente, e una scadenza che
  // non si annuncia è una trappola. È la stessa lezione del suggerimento
  // impedito — si dice prima, non dopo aver premuto il tasto.
  autunno: "è arrivato l'autunno: d'inverno la valle dà poco",
  inverno: "è arrivato l'inverno",
  primavera: "è arrivata la primavera",
};

// Restituisce la stagione appena arrivata, o null se non è cambiato niente:
// chi chiama deve poter dire "l'inverno ha preso l'orto" invece di due
// messaggi che si coprono a vicenda.
function vestiLaValle() {
  const acquaCambiata = acqua.aggiorna([...entita.tutte(), ...fauna.tutte(), ...polli.tutte()]);
  if (acquaCambiata.riportati.includes(eroe)) {
    pesca.interrompi();
    annuncia("il disgelo ti riporta a riva", "#8fb8d8");
  }
  const stagione = stagioni.stagioneCorrente();
  if (stagione === stagioneVestita) return null;
  const prima = stagioneVestita;
  stagioneVestita = stagione;
  mappa.impostaTavolozze(tavolozzaDi(stagione), tavolozzaBagnataDi(stagione));
  // Anche le finestre che guardano la valle dall'alto: è la stessa valle, e
  // una valle grigia in mezzo allo schermo e verde nell'angolo in basso a
  // destra si legge come un riquadro dimenticato acceso. Le tinte stanno in
  // un posto solo e le due finestre si ridipingono da sé.
  if (tinte.impostaTavolozza(tavolozzaDi(stagione))) {
    minimappa.ridipingiSeServe(stagione === "inverno");
    mappaGrande.ridipingiSeServe(stagione === "inverno");
  }
  // I fiori sono l'altra metà della primavera: due verdi leggermente diversi
  // non bastavano a distinguerla dall'estate.
  mappa.impostaFioritura(stagioni.fiorisce(stagione) ? FIORI : null);
  // E d'inverno le piante degli orti abbandonati seccano (M7.18.33).
  mappa.impostaOrtiSecchi(stagione === "inverno");
  // Al primo giro non si annuncia niente: "è arrivata l'estate" appena aperto
  // il gioco è rumore, perché non è arrivato niente — si è cominciato lì.
  return prima === null ? null : stagione;
}

// --- la partita: salvare e caricare ---------------------------------------

// L'unico pezzo di DOM che serve al gioco oltre al canvas: un ingresso per i
// file, nascosto, aperto dal tasto. Sta qui perché questo è il modulo che
// possiede il DOM — le regole non sanno nemmeno che esista una pagina.
const ingressoFile = document.createElement("input");
ingressoFile.type = "file";
ingressoFile.accept = "application/json,.json";
ingressoFile.hidden = true;
document.body.appendChild(ingressoFile);

function scarica(testo, nomeFile) {
  const indirizzo = URL.createObjectURL(new Blob([testo], { type: "application/json" }));
  const collegamento = document.createElement("a");
  collegamento.href = indirizzo;
  collegamento.download = nomeFile;
  collegamento.click();
  URL.revokeObjectURL(indirizzo);
}

// Si esporta la partita in corso e non una casella: il file è il modo di
// portarsi la valle su un altro computer, e quello che si vuole portare è
// dove si è arrivati adesso.
function esportaSuFile() {
  const stato = salvataggio.istantanea(eroe, casellaScelta);
  try {
    scarica(JSON.stringify(stato, null, 1), salvataggio.nomeFile(stato));
  } catch {
    annuncia("esportazione non riuscita", "#c0705f");
    return;
  }
  annuncia("partita esportata", "#9ec97e");
}

function importaDaFile() {
  ingressoFile.value = "";
  ingressoFile.click();
}

// L'attesa del file è l'unica cosa asincrona del gioco, e sta fuori dal ciclo
// apposta: il ciclo gira a sessanta fotogrammi al secondo e non può fermarsi
// ad aspettare che qualcuno scelga un file.
ingressoFile.addEventListener("change", async () => {
  const file = ingressoFile.files?.[0];
  if (!file) return;

  let stato = null;
  try {
    stato = JSON.parse(await file.text());
  } catch {
    annuncia("il file non è leggibile", "#c0705f");
    return;
  }
  if (!salvataggio.valido(stato)) {
    annuncia("non è un salvataggio di questa versione", "#c0705f");
    return;
  }

  const ripreso = salvataggio.applica(stato);
  if (!ripreso) {
    annuncia("salvataggio illeggibile", "#c0705f");
    return;
  }
  riprendi(ripreso);
  annuncia("partita importata dal file", "#9ec97e");
});

// --- la rete --------------------------------------------------------------

// Ogni salvataggio sale, automatico o a mano che sia. Non si aspetta la
// risposta: il ciclo di gioco non si ferma per la rete, e se la salita
// fallisce il salvataggio locale è già scritto — il danno è che la copia in
// rete resta indietro di un salvataggio, non che si perda qualcosa.
// Vero quando in rete c'è una partita che questo computer non ha mai visto.
// Finché è così le salite automatiche non ci provano nemmeno: ripetere lo
// stesso rifiuto a ogni alba sarebbe rumore, e il posto dove si risolve è il
// pannello della rete.
let conflitto = false;

function fallaSalire(stato) {
  if (!sincronia.codiceAttivo() || !sincronia.configurata()) return;
  if (conflitto) return;
  sincronia.manda(stato).then((esito) => {
    if (esito.ok) return;
    if (esito.conflitto) {
      conflitto = true;
      annuncia("in rete c'è un'altra partita: apri P", "#c0705f");
      return;
    }
    annuncia(`in rete non è salita: ${esito.perche}`, "#c0705f");
  });
}

// Cosa c'è in rete, chiesto una volta sola quando serve mostrarlo. Il
// risultato arriva dopo, e il disegno nel frattempo dice "controllo".
function guardaLaRete() {
  nuvola = "attesa";
  if (!sincronia.codiceAttivo() || !sincronia.configurata()) {
    nuvola = null;
    return;
  }
  sincronia.sbircia().then((esito) => {
    nuvola = esito.ok ? esito : null;
  });
}

function accendiLaRete(codice) {
  if (!sincronia.attiva(codice)) {
    annuncia("non si riesce a ricordare il codice", "#c0705f");
    return;
  }
  guardaLaRete();
  conflitto = false;
  annuncia("sincronia accesa", "#9ec97e");
  // La partita in corso sale subito: senza, il codice esisterebbe ma in rete
  // non ci sarebbe niente finché non capita un salvataggio, e sull'altro
  // computer si troverebbe il vuoto.
  fallaSalire(salvataggio.istantanea(eroe, casellaScelta));
}

function riprendiDallaRete() {
  annuncia("scarico dalla rete...", "#8fa8d8");
  sincronia.prendi().then((esito) => {
    if (!esito.ok) {
      annuncia(esito.perche, "#c0705f");
      return;
    }
    const ripreso = salvataggio.applica(esito.stato);
    if (!ripreso) {
      annuncia("la partita in rete è illeggibile", "#c0705f");
      return;
    }
    riprendi(ripreso);
    // Riprendere è il modo legittimo di prendersi il turno: da qui in poi
    // questo computer ha visto quello che c'è in rete e può riscriverlo.
    conflitto = false;
    annuncia("partita ripresa dalla rete", "#9ec97e");
  });
}

// La via d'uscita dal conflitto quando si vuole tenere quella di qui. Sta
// dietro un tasto suo e non capita mai da sola: è l'unico gesto del gioco che
// cancella davvero qualcosa che sta altrove.
function sovrascriviLaRete() {
  annuncia("mando su comunque...", "#8fa8d8");
  sincronia.manda(salvataggio.istantanea(eroe, casellaScelta), true).then((esito) => {
    if (!esito.ok) {
      annuncia(esito.perche, "#c0705f");
      return;
    }
    conflitto = false;
    guardaLaRete();
    annuncia("la rete ora ha questa partita", "#9ec97e");
  });
}

function caselleDiSalvataggio() {
  return salvataggio.elenco().map((voce) => ({
    ...voce,
    automatico: salvataggio.eAutomatico(voce.slot),
  }));
}

function salvaIn(voce) {
  if (voce.automatico) {
    annuncia("questa casella la scrive l'alba", "#c0705f");
    return;
  }
  const stato = salvataggio.istantanea(eroe, casellaScelta);
  const esito = salvataggio.scrivi(voce.slot, stato);
  if (!esito.ok) {
    annuncia(esito.perche, "#c0705f");
    return;
  }
  fallaSalire(stato);
  // Si chiude da sola: salvare è un gesto che finisce lì, e lasciare aperta la
  // schermata costringerebbe a un tasto in più per tornare a giocare.
  partitaAperta = false;
  annuncia("partita salvata", "#9ec97e");
}

function caricaDa(voce) {
  if (voce.vuoto) {
    annuncia("questa casella è vuota", "#c0705f");
    return;
  }
  const ripreso = salvataggio.applica(salvataggio.leggi(voce.slot));
  if (!ripreso) {
    annuncia("salvataggio illeggibile", "#c0705f");
    return;
  }
  riprendi(ripreso);
  annuncia("partita ripresa", "#9ec97e");
}

// Quello che va rimesso a posto qui e non nelle regole: l'entità dell'eroe, la
// camera, la minimappa, i conti del ciclo. Lo stesso pezzo serve a una casella
// e a un file, e scritto due volte sarebbe la seconda a restare indietro.
function riprendi(ripreso) {
  pesca.interrompi();
  // L'eroe si rifà invece di essere spostato: un'entità caricata deve tornare
  // allo stato che avrebbe appena creata — niente passo a metà, niente
  // direzione ereditata dalla partita di prima.
  infetti.svuota();
  fiamma.reimposta();
  // E il riparo, per la stessa ragione: la stanza in cui si stava non è quella
  // della partita che si sta aprendo, e tenersela vorrebbe dire un caricamento
  // che per mezzo secondo non gela in mezzo alla neve.
  riparo.reimposta();
  luogoAttuale = null;
  fasciaAttuale = null;
  // Le notizie in fila erano della partita che si lascia (M7.18.72).
  inFila.length = 0;
  entita.svuota();
  eroe = entita.aggiungi(giocatore.crea(ripreso.eroe.px, ripreso.eroe.py));
  eroe.guarda = ripreso.eroe.guarda ?? "giu";
  schermo.centraSu(eroe.px, eroe.py);

  casellaScelta = ripreso.casella;
  simulazione.resoconto();
  // L'alba di oggi conta come già scritta se è già passata: riprendere non
  // deve sovrascrivere la casella automatica con la partita appena ripresa.
  albaScritta = tempo.oraCorrente() >= tempo.ALBA_PIENA ? ripreso.giorno : ripreso.giorno - 1;
  colpito = null;
  lumi.length = 0;

  // La valle si rimette la stagione giusta senza annunciare un arrivo: non è
  // arrivato niente, si è ripreso da lì.
  // Un salvataggio si scrive da vivi, quindi riprendere significa sempre
  // essere in piedi. Gli infetti se ne sono andati con entita.svuota(): non
  // stanno nel salvataggio, quindi quelli di prima non c'entrano niente con
  // la notte in cui si riprende, e ne arriveranno di nuovi se è buio.
  mortoDi = null;
  corpo = null;
  gelando = null;
  lampoDanno = 0;
  chiasso.reimposta();

  stagioneVestita = null;
  vestiLaValle();
  minimappa.dimentica();
  minimappa.aggiorna(eroe);
  // L'atlante di prima descrive un'altra valle. Si rifà da quello che il
  // salvataggio dice di aver visto: qualche centinaio di settori, sedici
  // valutazioni l'uno, e capita una volta per caricamento.
  mappaGrande.dimentica();
  mappaGrande.aggiorna();

  partitaAperta = false;
  mappaAperta = false;
  // Riprendere dal titolo comincia la partita: da una casella, da un file o
  // dalla rete che sia, e anche quando la risposta arriva dopo.
  if (iniziale !== null) chiudiLIniziale();
}

// Quello che dal titolo non si può fare: non c'è ancora una partita, e le tre
// cose qui sotto la manderebbero da qualche parte. Detto invece di tacere,
// perché un tasto che non risponde sembra un tasto rotto.
function nienteDaMandare() {
  annuncia("prima comincia o carica una partita", "#c9b189");
}

// I tasti del pannello della rete. Ogni ramo finisce con un ritorno perché
// due azioni nello stesso fotogramma qui vorrebbero dire accendere e spegnere
// la sincronia in un sessantesimo di secondo.
function leggiRete() {
  if (!sincronia.configurata()) return;

  const codice = sincronia.codiceAttivo();

  if (comandi.appenaPremuto("importa") && !codice) {
    // Da qui in poi la tastiera scrive invece di comandare, finché non si
    // conferma o si annulla.
    comandi.iniziaScrittura(24);
    scrittaInCorso = "";
    return;
  }

  if (comandi.appenaPremuto("spegni") && codice) {
    sincronia.spegni();
    nuvola = null;
    conflitto = false;
    annuncia("sincronia spenta", "#c9b189");
    return;
  }

  if (comandi.appenaPremuto("esporta") && codice) {
    if (caricaDalTitolo) nienteDaMandare();
    else sovrascriviLaRete();
    return;
  }

  if (!comandi.appenaPremuto("usa")) return;

  if (codice) riprendiDallaRete();
  else if (caricaDalTitolo) nienteDaMandare();
  else accendiLaRete(sincronia.codiceNuovo());
}

// La scrittura vive fuori dal giro dei comandi: mentre è attiva la tastiera è
// tutta sua, e qui si guarda solo se è finita.
function leggiScrittura() {
  scrittaInCorso = comandi.testoScritto();
  const stato = comandi.fineScritturaSeFinita();
  if (!stato) return;

  scrittaInCorso = null;
  if (stato.annullato) return;

  const codice = sincronia.normalizza(stato.testo);
  if (!codice) {
    annuncia("codice non valido", "#c0705f");
    return;
  }
  // Accendere con un codice altrui non manda su la partita di qui: sarebbe il
  // modo più veloce di cancellare quella che si voleva riprendere. Si guarda
  // cosa c'è e si decide.
  if (!sincronia.attiva(codice)) {
    annuncia("non si riesce a ricordare il codice", "#c0705f");
    return;
  }
  guardaLaRete();
  // Chi scrive un codice altrui non ha ancora visto niente: finché non
  // riprende, questo computer non deve mandare su niente.
  conflitto = true;
  annuncia("codice scritto: ora riprendi", "#9ec97e");
}

// Dal titolo si carica e basta: salvare una partita che non è cominciata
// vorrebbe dire riempire una casella con una valle vuota.
function modiDellaPartita() {
  return caricaDalTitolo ? ["carica", "rete"] : MODI_PARTITA;
}

function leggiPartita() {
  const voci = caselleDiSalvataggio();

  if (comandi.stoScrivendo() || scrittaInCorso !== null) {
    leggiScrittura();
    return;
  }

  for (let i = 0; i < voci.length; i += 1) {
    if (comandi.appenaPremuto(`casella${i + 1}`)) slotScelto = i;
  }
  // Destra e sinistra dentro un menu vogliono già dire "cambia colonna": non
  // serve un tasto nuovo per cambiare modo.
  if (comandi.appenaPremuto("sinistra") || comandi.appenaPremuto("destra")) {
    const passo = comandi.appenaPremuto("destra") ? 1 : -1;
    const modi = modiDellaPartita();
    const quale = modi.indexOf(modoPartita);
    modoPartita = modi[(quale + passo + modi.length) % modi.length];
    if (modoPartita === "rete") guardaLaRete();
  }

  if (modoPartita === "rete") {
    leggiRete();
    return;
  }

  // Il file non guarda le caselle: si esporta la partita in corso e si importa
  // dentro la partita in corso. Una casella è un posto dove tornare, un file è
  // il modo di portarsi la valle altrove.
  if (comandi.appenaPremuto("esporta")) {
    if (caricaDalTitolo) nienteDaMandare();
    else esportaSuFile();
    return;
  }
  if (comandi.appenaPremuto("importa")) {
    importaDaFile();
    return;
  }

  if (!comandi.appenaPremuto("usa")) return;
  const voce = voci[slotScelto];
  if (!voce) return;
  if (modoPartita === "salva" && !caricaDalTitolo) salvaIn(voce);
  else caricaDa(voce);
}

// --- le ricette -----------------------------------------------------------

function bancoQui() {
  return mappa.bancoVicino(Math.floor(eroe.px / TASSELLO), Math.floor(eroe.py / TASSELLO));
}

// Un fuoco acceso a due passi: la zuppa si cuoce accanto al fuoco, non
// davanti, come il banco — si gira per l'accampamento con la pentola, non ci
// si inchioda davanti alle braci.
function fuocoQui() {
  return mappa.fuocoVicino(Math.floor(eroe.px / TASSELLO), Math.floor(eroe.py / TASSELLO), 2);
}

// Le frecce e non più i tasti da 1 a 8.
//
// Le cifre sceglievano la ricetta, e con otto ricette il menu era pieno: la
// nona sarebbe stata irraggiungibile. Non era una scelta di misura, era un
// tetto — e toglierlo vuol dire un cursore, che è poi quello che la cassa fa
// già dalla sua schermata. Un pannello, un modo di muoversi dentro.
function leggiLeRicette() {
  const prima = ricettaScelta;
  if (comandi.appenaPremuto("su")) ricettaScelta = Math.max(0, ricettaScelta - 1);
  const elenco = ricetteVisibili();
  if (comandi.appenaPremuto("giu")) ricettaScelta = Math.min(elenco.length - 1, ricettaScelta + 1);
  ricettaScelta = Math.min(ricettaScelta, elenco.length - 1);
  if (ricettaScelta !== prima) suono.suona(SCELTA);

  if (!comandi.appenaPremuto("usa")) return;

  const ricetta = elenco[ricettaScelta];
  const esito = fai(ricetta, alBanco, alFuoco);
  suono.suona(esito.fatto ? FATTO : NEGATO);
  if (esito.fatto) {
    // Riparando si dice anche quanto regge adesso: una riparazione che non
    // torna al numero di prima va detta, altrimenti sembra un errore del
    // gioco la prima volta che si guarda la barra.
    const quanto = ricetta.ripara ? ` (tiene ${esito.massimo})` : "";
    annuncia(`${ricetta.ripara ? "riparato" : "fatto"}: ${nomeDi(ricetta.produce.cosa)}${quanto}`, "#9ec97e");
  }
  else if (esito.perche === "banco") {
    // Il ferro (M7.18.72) vuole anche il fuoco: se mancano tutti e due si
    // dicono tutti e due, così non si torna al banco per sentirsi dire l'altro.
    annuncia(ricetta.fuoco && !alFuoco ? "questo vuole un banco e un fuoco acceso vicino" : "questo vuole un banco da lavoro", "#c9b189");
  }
  else if (esito.perche === "fuoco") annuncia("questo vuole un fuoco acceso vicino", "#c9b189");
  else if (esito.perche === "integro") annuncia("nessun attrezzo da riparare di questo tipo", "#c9b189");
  else if (esito.perche === "consumato") annuncia("troppo consumato: va rifatto", "#c0705f");
  else if (esito.perche === "zaino") annuncia("zaino pieno: getta qualcosa con G", "#c0705f");
  else annuncia("materiali insufficienti", "#c0705f");
}

// --- la cassa -------------------------------------------------------------

function chiudiLaCassa() {
  suono.suona(COPERCHIO, { tono: 1.15 });
  cassaAperta = null;
  cassaScelta = 0;
}

// Il cursore si muove su una griglia di quattro per cinque, e il confine fra
// cassa e zaino non è un salto: è la riga dopo. Due griglie separate avrebbero
// voluto dire un tasto per passare dall'una all'altra, cioè una cosa in più da
// imparare per un gesto che le frecce già sanno fare.
//
// Si ferma ai bordi invece di girare intorno. In un menu di quattro voci
// girare fa comodo; qui, con due parti che hanno significati opposti, uscire
// da sopra e ricomparire nello zaino farebbe spostare la roba dalla parte
// sbagliata.
const COLONNE_CASSA = 4;

function muoviIlCursore() {
  const righe = hud.CASSA_TOTALI / COLONNE_CASSA;
  let riga = Math.floor(cassaScelta / COLONNE_CASSA);
  let colonna = cassaScelta % COLONNE_CASSA;
  const prima = cassaScelta;

  if (comandi.appenaPremuto("sinistra")) colonna = Math.max(0, colonna - 1);
  if (comandi.appenaPremuto("destra")) colonna = Math.min(COLONNE_CASSA - 1, colonna + 1);
  if (comandi.appenaPremuto("su")) riga = Math.max(0, riga - 1);
  if (comandi.appenaPremuto("giu")) riga = Math.min(righe - 1, riga + 1);

  cassaScelta = riga * COLONNE_CASSA + colonna;
  if (cassaScelta !== prima) suono.suona(SCELTA);
}

function leggiLaCassa() {
  // Si chiude con lo stesso tasto che apre le costruzioni. Non è un caso
  // libero: "C" in questo gioco vuol già dire "apri e chiudi il pannello", e
  // dargli anche questo pannello è una regola in meno invece di un tasto in
  // più.
  if (comandi.appenaPremuto("ricette")) {
    chiudiLaCassa();
    return;
  }

  const { tx, ty } = cassaAperta;
  // La cassa può sparire da sotto i piedi in un modo solo — si muore con la
  // schermata aperta — ma basta quello per doverlo chiedere.
  if (!contenitori.esiste(tx, ty)) {
    cassaAperta = null;
    return;
  }

  muoviIlCursore();

  if (comandi.appenaPremuto("spegni")) {
    const esito = azioni.smonta(tx, ty);
    if (esito?.tipo === "smontata") {
      suono.suona(COPERCHIO, { tono: 0.85 });
      cassaAperta = null;
      cassaScelta = 0;
      annuncia("cassa smontata", "#9ec97e");
    } else if (esito?.tipo === "nonEVuota") {
      suono.suona(NEGATO);
      annuncia("prima svuotala", "#c9b189");
    } else if (esito?.tipo === "zainoPieno") {
      suono.suona(NEGATO);
      annuncia("zaino pieno: getta qualcosa con G", "#c0705f");
    }
    return;
  }

  if (!comandi.appenaPremuto("usa")) return;

  const versoLaCassa = cassaScelta >= contenitori.CASELLE;
  const indice = versoLaCassa ? cassaScelta - contenitori.CASELLE : cassaScelta;
  const esito = contenitori.sposta(tx, ty, versoLaCassa, indice);
  if (!esito) return;
  if (esito.tipo === "vivo") {
    suono.suona(NEGATO);
    annuncia("un pollo vivo non sta in una cassa", "#c0705f");
    return;
  }
  if (esito.tipo === "pieno") {
    suono.suona(NEGATO);
    annuncia(versoLaCassa ? "la cassa è piena" : "zaino pieno", "#c0705f");
    return;
  }
  suono.suona(versoLaCassa ? POSA : PRESO);
  if (esito.imparato) {
    const scoperta = scopertaDi(esito.imparato);
    annuncia(scoperta.testo, scoperta.colore, scoperta.sotto);
    diario.scrivi(scoperta.diario, scoperta.colore);
  }
}

// --- la schermata iniziale -------------------------------------------------

// Le voci del titolo, nell'ordine in cui si leggono.
const VOCI_TITOLO = ["nuova", "carica", "comandi"];

// Su e giù scelgono, la barra o invio confermano, Esc torna indietro. È lo
// stesso modo di muoversi del pannello delle ricette: un menu solo da
// imparare.
function scorri(quante) {
  const prima = rigaIniziale;
  if (comandi.appenaPremuto("su")) rigaIniziale = Math.max(0, rigaIniziale - 1);
  if (comandi.appenaPremuto("giu")) rigaIniziale = Math.min(quante - 1, rigaIniziale + 1);
  if (rigaIniziale !== prima) suono.suona(SCELTA);
  return rigaIniziale !== prima;
}

// Il giorno dell'anno di una stagione e di un giorno dentro di essa: l'estate
// comincia il giorno uno, e ogni stagione dura GIORNI_PER_STAGIONE giorni.
function giornoDellAnno(stagione, giorno) {
  return stagione * stagioni.GIORNI_PER_STAGIONE + giorno + 1;
}

function leggiLIniziale() {
  // Il pannello delle partite aperto dal titolo si chiude come si chiude
  // sempre, con P, oppure con Esc; e chiuso si torna al titolo.
  if (partitaAperta) {
    if (!comandi.stoScrivendo() && scrittaInCorso === null
      && (comandi.appenaPremuto("partita") || comandi.appenaPremuto("indietro"))) {
      partitaAperta = false;
      caricaDalTitolo = false;
      return;
    }
    leggiPartita();
    return;
  }

  // La lista dei comandi si chiude come si apre, con la barra, o con Esc; e
  // si torna sulla sua voce.
  if (iniziale === "comandi") {
    if (comandi.appenaPremuto("usa") || comandi.appenaPremuto("indietro") || comandi.appenaPremuto("aiuto")) {
      iniziale = "titolo";
      rigaIniziale = VOCI_TITOLO.indexOf("comandi");
    }
    return;
  }

  if (iniziale === "titolo") {
    scorri(VOCI_TITOLO.length);
    if (!comandi.appenaPremuto("usa")) return;
    suono.sblocca();
    if (VOCI_TITOLO[rigaIniziale] === "comandi") {
      iniziale = "comandi";
      return;
    }
    if (VOCI_TITOLO[rigaIniziale] === "carica") {
      partitaAperta = true;
      caricaDalTitolo = true;
      modoPartita = "carica";
      slotScelto = 0;
      return;
    }
    // Si parte dalla stagione in cui la valle è adesso — l'estate, o quella
    // chiesta con "?giorno=" nell'indirizzo — così chi preme la barra due
    // volte di fila comincia da dove avrebbe cominciato comunque.
    iniziale = "stagione";
    rigaIniziale = stagioni.STAGIONI.indexOf(stagioni.stagioneCorrente());
    return;
  }

  if (iniziale === "stagione") {
    if (comandi.appenaPremuto("indietro")) {
      iniziale = "titolo";
      rigaIniziale = 0;
      return;
    }
    if (scorri(stagioni.STAGIONI.length)) provaIlGiorno(giornoDellAnno(rigaIniziale, 0));
    if (!comandi.appenaPremuto("usa")) return;
    stagioneIniziale = rigaIniziale;
    iniziale = "giorno";
    rigaIniziale = stagioni.stagioneCorrente() === stagioni.STAGIONI[stagioneIniziale]
      ? stagioni.giornoNellaStagione() - 1
      : 0;
    provaIlGiorno(giornoDellAnno(stagioneIniziale, rigaIniziale));
    return;
  }

  // Il giorno dentro la stagione scelta.
  if (comandi.appenaPremuto("indietro")) {
    iniziale = "stagione";
    rigaIniziale = stagioneIniziale;
    return;
  }
  if (scorri(stagioni.GIORNI_PER_STAGIONE)) provaIlGiorno(giornoDellAnno(stagioneIniziale, rigaIniziale));
  if (comandi.appenaPremuto("usa")) avviaNuovaPartita(giornoDellAnno(stagioneIniziale, rigaIniziale));
}

// --- comandi --------------------------------------------------------------

function leggiComandi(passo) {
  // La morte viene prima di tutto il resto, apertura compresa: è l'unica
  // schermata che non si toglie con un tasto qualsiasi. Si legge cos'è
  // successo, e poi si decide di continuare.
  if (mortoDi !== null) {
    if (comandi.appenaPremuto("usa")) nuovoSuperstite();
    return;
  }

  // La schermata del grano antico (M7.18.70), come quella della morte: si
  // legge, e la barra — o Esc — la chiude. Il mondo intanto sta fermo.
  if (granoAnticoAperto) {
    if (comandi.appenaPremuto("usa") || comandi.appenaPremuto("indietro")) granoAnticoAperto = false;
    return;
  }

  // La schermata iniziale prende tutti i comandi: nessuno dei suoi tasti deve
  // valere anche come gesto nel mondo, altrimenti la barra che conferma
  // "avvia" darebbe anche una zappata a caso.
  if (iniziale !== null) {
    leggiLIniziale();
    return;
  }

  // La cassa prende tutti i comandi finché è aperta, e sta prima della
  // partita per questo: modale vuol dire modale, e aprire il salvataggio sopra
  // una cassa sarebbe due schermate una sull'altra.
  if (cassaAperta) {
    leggiLaCassa();
    return;
  }

  // La mappa aperta legge i tasti prima di ogni altro pannello (M7.18.60.2).
  // Prima stava in fondo: con la mappa aperta C apriva le ricette sotto la
  // carta, invisibili, e le ricette si prendevano tutti i tasti — TAB
  // compreso — quindi la mappa non si chiudeva più.
  //
  // Adesso C, H e P chiudono la mappa e aprono il loro pannello (M7.18.60.3):
  // il tasto passa avanti, a chi lo legge qui sotto. TAB la chiude, e anche
  // Esc quando non si sta mettendo un segno. Tutto il resto è suo.
  if (mappaAperta) {
    const pannello = comandi.appenaPremuto("ricette") || comandi.appenaPremuto("aiuto")
      || comandi.appenaPremuto("partita") || comandi.appenaPremuto("diario");
    if (pannello) {
      mappaAperta = false;
    } else {
      const chiudi = comandi.appenaPremuto("mappa")
        || (comandi.appenaPremuto("indietro") && mappaGrande.modalita().modo === "sfoglia");
      if (chiudi) mappaAperta = false;
      else mappaGrande.naviga(passo, eroe);
      return;
    }
  }

  // La lista dei comandi, come le ricette, prende tutti i tasti finché è
  // aperta: si chiude con H, con Esc o con la barra, e il mondo intanto sta
  // fermo — si apre per leggere, non mentre qualcuno ti insegue.
  if (comandi.appenaPremuto("aiuto") && !partitaAperta) {
    comandiAperti = !comandiAperti;
    ricetteAperte = false;
    mappaAperta = false;
    diarioAperto = false;
    return;
  }
  if (comandiAperti) {
    if (comandi.appenaPremuto("indietro") || comandi.appenaPremuto("usa")) comandiAperti = false;
    return;
  }

  // Il diario (M7.18.64), come i comandi: prende tutti i tasti finché è
  // aperto, il mondo sta fermo, e si chiude con N, Esc o la barra. Su e giù
  // scorrono, di una voce alla volta.
  if (comandi.appenaPremuto("diario") && !partitaAperta) {
    diarioAperto = !diarioAperto;
    diarioInizio = 0;
    ricetteAperte = false;
    comandiAperti = false;
    mappaAperta = false;
    return;
  }
  if (diarioAperto) {
    if (comandi.appenaPremuto("indietro") || comandi.appenaPremuto("usa")) diarioAperto = false;
    else if (comandi.appenaPremuto("giu")) diarioInizio = Math.min(Math.max(0, diario.quante() - 1), diarioInizio + 1);
    else if (comandi.appenaPremuto("su")) diarioInizio = Math.max(0, diarioInizio - 1);
    return;
  }

  // Le ricette, come la cassa, prendono tutti i comandi finché sono aperte.
  // Da quando si scelgono con le frecce non potrebbe essere altrimenti: le
  // frecce sono anche il camminare, e un pannello che lascia passare il
  // movimento è un pannello che fa camminare mentre si sceglie.
  if (comandi.appenaPremuto("ricette")) {
    ricetteAperte = !ricetteAperte;
    ricettaScelta = 0;
    if (ricetteAperte) { alBanco = bancoQui(); alFuoco = fuocoQui(); }
    return;
  }

  if (ricetteAperte) {
    leggiLeRicette();
    return;
  }

  // La schermata della partita prende tutti i comandi finché è aperta. Un
  // tasto che vale in due posti alla volta è un tasto che salva quando volevi
  // camminare.
  if (comandi.appenaPremuto("partita")) {
    partitaAperta = !partitaAperta;
    slotScelto = 0;
    ricetteAperte = false;
    mappaAperta = false;
    // Chiudendo si lascia perdere anche una scrittura a metà: uscire dalla
    // schermata con la tastiera ancora in modo scrittura vorrebbe dire un
    // gioco che non risponde più ai comandi.
    if (!partitaAperta) {
      comandi.fineScrittura();
      scrittaInCorso = null;
    } else if (modoPartita === "rete") {
      guardaLaRete();
    }
    return;
  }
  if (partitaAperta) {
    leggiPartita();
    return;
  }

  for (let i = 0; i < comandi.CASELLE; i += 1) {
    if (comandi.appenaPremuto(`casella${i + 1}`)) {
      suono.suona(SCELTA);
      casellaScelta = i;
    }
  }

  if (comandi.appenaPremuto("minimappa")) minimappaVisibile = !minimappaVisibile;

  // Il volume gira fra muto, piano e forte. Si dice a schermo perché muto e
  // piano, con niente che stia suonando in quel momento, sono indistinguibili
  // — e un tasto che sembra non fare niente si preme due volte.
  if (comandi.appenaPremuto("suono")) {
    const adesso = suono.cambiaLivello();
    suono.suona(SCELTA);
    annuncia(`suono: ${adesso}`, "#8fa8d8");
  }
  // Gli effetti di luce e d'aria (M7.18.44), per confrontarli col prima.
  if (comandi.appenaPremuto("luci")) {
    const accesi = effetti.alterna();
    suono.suona(SCELTA);
    annuncia(`effetti di luce: ${accesi ? "accesi" : "spenti"}`, "#e0b46a");
  }

  // Aperta, si prende tutti i tasti (vedi sopra): non c'è niente da fare
  // guardando una mappa, e lasciar passare la barra vorrebbe dire dare una
  // zappata al buio. I tasti servono a lei: WASD e le frecce la spostano, Q
  // ed E lo zoom.
  if (comandi.appenaPremuto("mappa")) {
    mappaAperta = true;
    ricetteAperte = false;
    // Si apre sempre su di te (M7.18.39).
    mappaGrande.apri(eroe);
    return;
  }

  if (comandi.appenaPremuto("consuma")) {
    // A mani vuote "E" spoglia. È il solo significato che quel tasto non
    // aveva ancora, e non ne serve uno nuovo da imparare: quello che hai
    // addosso non sta in nessuna casella, quindi non c'è modo di puntarlo.
    const esito = cosaInMano() ? azioni.consuma(cosaInMano(), casellaScelta) : azioni.spogliati();
    if (esito?.tipo === "consumato") {
      // Bere e mangiare sono lo stesso tasto ma non lo stesso gesto, e a
      // deciderlo è cosa è stato ristorato invece di un elenco di cose da
      // bere da tenere aggiornato altrove.
      const beve = (esito.ristorato?.sete ?? 0) > 0;
      suono.suona(beve ? SORSO : MANGIA);
      annuncia(beve ? "bevi" : `mangi: ${nomeDi(esito.cosa)}`, beve ? "#8fb8d8" : "#9ec97e");
    }
    else if (esito?.tipo === "medicato") {
      suono.suona(BENDA);
      annuncia(esito.curata ? "fasciato: l'infezione è passata" : "ti sei fasciato", "#9ec97e");
    } else if (esito?.tipo === "indossato") {
      suono.suona(POSA);
      annuncia(esito.tolto ? `hai cambiato: ${nomeDi(esito.cosa)}` : `indossi: ${nomeDi(esito.cosa)}`, "#9ec97e");
    } else if (esito?.tipo === "tolto") {
      suono.suona(POSA);
      annuncia(`ti sei tolto: ${nomeDi(esito.cosa)}`, "#c9b189");
    } else if (esito?.tipo === "zainoPieno") {
      suono.suona(NEGATO);
      annuncia("zaino pieno: getta qualcosa con G", "#c0705f");
    } else if (esito?.tipo === "nonServe") {
      suono.suona(NEGATO);
      annuncia("non ne hai bisogno adesso", "#c9b189");
    }
  }

  if (comandi.appenaPremuto("getta")) {
    const esito = azioni.getta(eroe, casellaScelta);
    if (esito?.tipo === "gettato") {
      suono.suona(POSA);
      annuncia(`posato per terra: ${esito.quante} ${nomeDi(esito.cosa)}`, "#c9b189");
    } else if (esito?.tipo === "polloLiberato") {
      suono.suona(POSA);
      annuncia(esito.nelRecinto ? "il pollo è nel recinto" : "il pollo scappa", esito.nelRecinto ? "#9ec97e" : "#c9b189");
    } else if (esito?.tipo === "nonCePosto") {
      suono.suona(NEGATO);
      annuncia("davanti non c'è posto", "#c0705f");
    }
  }

  // X smonta quello che hai davanti e che hai costruito tu; Spazio lo usa. È
  // un tasto solo per una regola sola, e il promemoria accanto allo zaino dice
  // di volta in volta cosa toglierebbe.
  if (comandi.appenaPremuto("spegni")) {
    const esito = azioni.smontaDavanti(eroe, cosaInMano());
    if (esito?.tipo === "smontato") {
      suono.suona(POSA, { tono: esito.cosa === "porta" ? 0.85 : 1 });
      // "Smontato: cassa" e non "cassa smontata": è la stessa forma di
      // "posato:" e di "fatto:", e per di più non deve accordarsi con niente —
      // una porta smontato sarebbe italiano sbagliato scritto dal gioco.
      annuncia(esito.frase ?? `${esito.detto}: ${nomeDi(esito.cosa)}`, "#9ec97e");
    } else if (esito?.tipo === "impedito") {
      suono.suona(NEGATO);
      annuncia(esito.messaggio, "#c0705f");
    }
  }

  if (!comandi.appenaPremuto("usa")) return;

  const esito = azioni.agisci(eroe, cosaInMano(), casellaScelta);
  if (!esito) return;
  // Da M7.18.51 il superstite fa il gesto di quello che ha fatto: il braccio
  // su e giù per un colpo, chinato per quello che si prende o si mette a terra.
  giocatore.gesto(eroe, giocatore.gestoDi(esito));

  if (esito.tipo === "colpo" || esito.tipo === "raccolto") {
    const finale = esito.tipo === "raccolto";
    // Qui c'era il debito più vecchio del gioco: tremolio e scheggie erano un
    // ripiego dichiarato, e quello che mancava al gesto era il suono. La frase
    // scritta allora diceva già cosa serviva — un tonfo sordo per il legno,
    // uno schiocco secco per la pietra — ed è quella che arte/voci.js ha messo
    // in numeri.
    //
    // L'altezza cambia di poco da un tassello all'altro, e non a caso:
    // l'impronta delle coordinate è la stessa funzione da cui nasce tutta la
    // valle (vedi motore/casuale.js). Lo stesso albero suona sempre uguale,
    // due alberi vicini no, e Math.random non compare nemmeno qui.
    const tono = 0.9 + impronta(esito.tx, esito.ty, 0x5c01f0) * 0.22;
    suono.suona(colpoDi(esito.voce, finale), { tono });
    colpito = { tx: esito.tx, ty: esito.ty, resta: DURATA_TREMOLIO };
    // Spaccare si sente da mezzo schermo. È il gesto che il giocatore fa più
    // spesso senza pensarci, ed è qui che di notte smette di essere gratis.
    chiasso.colpo();
    if (esito.scheggie) {
      // Il colpo che stacca ne sparge di più e più lontano: è la differenza
      // fra "l'hai preso" e "è venuto giù". Adesso la stessa differenza la
      // dice anche la voce, che per l'ultimo colpo è più grave e più lunga.
      scheggie.sparge(
        esito.tx * TASSELLO + TASSELLO / 2,
        esito.ty * TASSELLO + TASSELLO / 2,
        finale ? 26 : 12,
        esito.scheggie,
        finale ? 1.5 : 1
      );
    }
  }

  // A ogni gesto la sua voce. Il messaggio dice cosa è successo, il suono dice
  // che è successo: il primo si legge, il secondo si sente senza guardare — ed
  // è la differenza fra zappare guardando i piedi e zappare guardando il buio
  // attorno, che di notte è quello che si vorrebbe fare.
  if (esito.tipo === "pesca") { suono.suona(ACQUA); annuncia("lenza in acqua: resta fermo", "#8fb8d8"); }
  if (esito.tipo === "pescaInterrotta") annuncia("lenza ritirata", "#c9b189");
  if (esito.tipo === "bevi") { suono.suona(SORSO); annuncia("bevi", "#8fb8d8"); }
  if (esito.tipo === "riempi") { suono.suona(ACQUA); annuncia(esito.annaffiatoio ? "annaffiatoio pieno" : `riempiti ${esito.quanti} secchi`, "#8fb8d8"); }
  if (esito.tipo === "zappa") { suono.suona(ZAPPA); annuncia("terra zappata", "#9ec97e"); }
  if (esito.tipo === "semina") { suono.suona(SEMINA); annuncia("seminato", "#9ec97e"); }
  if (esito.tipo === "innaffia") {
    suono.suona(ACQUA);
    annuncia(esito.quanti > 1 ? `innaffiati ${esito.quanti} tasselli${esito.vuoto ? ": annaffiatoio vuoto" : ""}`
      : esito.vuoto ? "innaffiato: annaffiatoio vuoto" : "innaffiato", "#8fb8d8");
  }
  if (esito.tipo === "interra") { suono.suona(ZAPPA); annuncia("interrata: la terra è più grassa", "#9ec97e"); }
  if (esito.tipo === "spargi") {
    suono.suona(SEMINA);
    annuncia(esito.cura ? "cenere sparsa: via i parassiti" : `${esito.cosa ?? "cenere"} sparsa: la terra è più grassa`, "#9ec97e");
  }
  if (esito.tipo === "cenere") { suono.suona(PRESO); annuncia(`+${esito.quante} cenere`, "#c9b189"); }
  // Dormire non ha voce, ed è l'unico gesto che non ne ha: fra il tasto e il
  // risveglio passano ore di gioco, e un suono attaccato a quel momento
  // racconterebbe il tasto invece della notte.
  if (esito.tipo === "dormi" && esito.sveglio) {
    // Svegliati di soprassalto (M7.18.63): in rosso e con la seconda riga,
    // perché non è un resoconto, è un pericolo.
    avvisoRisveglio = esito.svegliato
      ? { testo: "ti svegli di soprassalto", colore: "#c0705f", sotto: "qualcosa si muove là fuori", urgente: true }
      : { testo: esito.messaggio ?? `dormito ${(esito.secondi / riposo.ORA).toFixed(1)} ore: +${Math.round(esito.recuperata * 100)}% stamina`, colore: "#c9b189" };
  }

  // Dalla torre (M7.18.56): la carta si riempie in un colpo, e si dice quanti
  // luoghi unici si sono visti. I nomi stanno sulla carta, non qui: in una
  // riga sola non ci starebbero.
  // Il mulino e la chiesa (M7.18.57).
  if (esito.tipo === "macinato") {
    suono.suona(ZAPPA);
    annuncia(`+1 farina (${esito.farina}): cuocila al fuoco`, "#c9b189");
  }
  if (esito.tipo === "suonata") {
    suono.suona(CAMPANA);
    annuncia("la campana suona: fino all'alba vanno alla chiesa", "#f0c95a", "e adesso corri");
  }

  if (esito.tipo === "salito") {
    if (esito.scoperti.length > 0) mappaGrande.aggiungi(esito.scoperti);
    suono.suona(SCELTA);
    const n = esito.avvistati.length;
    annuncia(n > 0 ? `dalla torre: ${n} ${n === 1 ? "luogo nuovo" : "luoghi nuovi"}` : "dalla torre, niente di nuovo",
      "#f0c95a", n > 0 || esito.scoperti.length > 0 ? "guarda la mappa con TAB" : null);
  }

  // Il focolare che si carica è una cosa che si sente: è il gesto per cui si
  // torna a casa, e senza una riga sarebbe l'unica azione muta del gioco.
  //
  // La prima legna accende, le altre tre allungano, e il messaggio è lo stesso
  // per tutte e quattro: quello che conta saperlo è quanto ne ha dentro adesso.
  if (esito.tipo === "carica") {
    suono.suona(FATTO);
    annuncia(`${esito.fuoco}: ${esito.legna}/${esito.massimo} legna`, "#e0913a");
  }
  // Guardare è l'unica azione che non cambia niente, e serve a questo: la
  // fiamma è uguale con una legna e con quattro, quindi il conto va chiesto.
  // I polli e il pollaio (M7.18.18).
  if (esito.tipo === "polloPreso") {
    suono.suona(PRESO);
    annuncia(`preso: ${esito.gallo ? "un gallo" : "un pollo"} vivo regge una notte nello zaino`, "#9ec97e");
  }
  if (esito.tipo === "uovaPrese") {
    suono.suona(PRESO);
    annuncia(`+${esito.quante} ${esito.quante === 1 ? "uovo" : "uova"}`, "#9ec97e");
  }
  if (esito.tipo === "pollinaPresa") {
    suono.suona(PRESO);
    annuncia(`+${esito.quante} pollina: spargila sull'orto`, "#9ec97e");
  }
  if (esito.tipo === "zainoPieno") {
    suono.suona(NEGATO);
    annuncia("zaino pieno: getta qualcosa con G", "#c0705f");
  }
  if (esito.tipo === "polloUcciso") {
    suono.suona(PRESO);
    annuncia(esito.nelloZaino ? "+1 carne cruda" : "zaino pieno: la carne è persa", esito.nelloZaino ? "#9ec97e" : "#c0705f");
  }
  if (esito.tipo === "polloLiberato") {
    suono.suona(POSA);
    const chi = esito.gallo ? "il gallo" : "il pollo";
    annuncia(esito.nelRecinto ? `${chi} è nel recinto` : `${chi} scappa`, esito.nelRecinto ? "#9ec97e" : "#c9b189");
  }
  if (esito.tipo === "nutrito") {
    suono.suona(POSA);
    annuncia(`pollaio: ${esito.mangime}/${esito.massimo} mangime`, "#9ec97e");
  }
  if (esito.tipo === "pollaioGuardato") {
    suono.suona(SCELTA);
    const quanti = esito.polli === 1 ? "1 pollo" : `${esito.polli} polli`;
    const pollina = esito.pollina > 0 ? `, ${esito.pollina} pollina` : "";
    // Il prato si dice solo quando sfama qualcuno: d'autunno e d'inverno, o in
    // un recinto spoglio, "prato per 0" sarebbe rumore.
    const prato = esito.prato > 0 ? `, prato per ${esito.prato}` : "";
    const sazi = esito.mangime > 0 || esito.prato >= esito.polli;
    annuncia(`pollaio: ${esito.mangime}/${esito.massimo} mangime, ${quanti}${prato}${pollina}`, sazi ? "#c9b189" : "#c0705f");
  }
  if (esito.tipo === "guardato") {
    suono.suona(SCELTA);
    annuncia(esito.legna > 0
      ? `${esito.fuoco}: ${esito.legna}/${esito.massimo} legna`
      : `${esito.fuoco} spento: caricalo con la legna`, esito.legna > 0 ? "#e0913a" : "#c9b189");
  }
  // I due gesti dell'essiccatoio. Il secondo dice quante carni secche sono
  // uscite, perché è il numero che si stava aspettando per tre giorni.
  // Le parole al plurale arrivano da azioni.js insieme al gesto: "3 carni" e
  // "3 pesci" non si costruiscono da un identificatore senza scrivere prima o
  // poi "3 pesci secche".
  // Quanti ne ha appesi in tutto e non solo quanti ne sono entrati adesso: il
  // telaio si carica a file, e quello che si vuole sapere dopo il gesto è a
  // che punto è il telaio.
  if (esito.tipo === "stendi") { suono.suona(FATTO); annuncia(`a seccare: ${esito.appesi} ${esito.tanti}`, "#c9b189"); }
  if (esito.tipo === "ritira") { suono.suona(FATTO); annuncia(`ritirato: ${esito.dette}`, "#c9b189"); }
  if (esito.tipo === "cotto") { suono.suona(FATTO); annuncia(`sul fuoco: ${nomeDi(esito.diventa)}`, "#e0913a"); }

  if (esito.tipo === "porta") {
    // La stessa voce del coperchio, più grave: è un'anta di legno che gira,
    // ed è parente di una cassa che si apre più di quanto sia parente di
    // qualunque altro rumore che il gioco sappia già fare.
    suono.suona(COPERCHIO, { tono: esito.aperta ? 0.7 : 0.6 });
  }

  if (esito.tipo === "aperta") {
    suono.suona(COPERCHIO);
    cassaAperta = { tx: esito.tx, ty: esito.ty };
    cassaScelta = 0;
  }

  if (esito.tipo === "combattuto") {
    // Il sangue esce sempre, e in quantità diversa: un colpo che va a segno e
    // uno che finisce il lavoro non devono sembrare lo stesso gesto. È la
    // stessa regola delle scheggie sugli alberi.
    scheggie.sparge(esito.px, esito.py - 10, esito.caduto ? 24 : 9, ["A", "A", "n"], esito.caduto ? 1.5 : 0.9);
    suono.suona(COLPO_A_SEGNO);
    if (esito.caduto) {
      suono.suona(CADUTO);
      annuncia(esito.specie ? "animale abbattuto: macella con l'ascia" : "è caduto", "#9ec97e");
    }
  }

  if (esito.tipo === "frugato") {
    if (esito.presi.length === 0) annuncia("non aveva niente addosso", "#c9b189");
    else {
      suono.suona(PRESO);
      const elenco = esito.presi.map((v) => `+${v.quante} ${nomeDi(v.cosa)}`).join("  ");
      annuncia(esito.resta > 0 ? `${elenco}, il resto è ancora lì` : elenco, "#9ec97e");
    }
  }

  if (esito.tipo === "preso") {
    suono.suona(PRESO);
    const quanto = `+${esito.quante} ${nomeDi(esito.cosa)}`;
    annuncia(esito.resta > 0 ? `${quanto}, ne restano ${esito.resta}` : quanto, "#9ec97e");
  } else if (esito.tipo === "zainoPieno") {
    suono.suona(NEGATO);
    annuncia("zaino pieno: getta qualcosa con G", "#c0705f");
  } else if (esito.tipo === "raccolto") {
    // La prima spiga di grano antico (M7.18.70): la schermata, la campana e il
    // diario. Il raccolto si annuncia lo stesso qui sotto, e si legge dopo.
    if (esito.granoAnticoTornato) {
      granoAnticoAperto = true;
      suono.suona(CAMPANA);
      diario.scrivi("il grano antico è tornato nella valle", "#f0c95a");
    }
    const elenco = esito.ottenuto.map((v) => `+${v.quante} ${nomeDi(v.cosa)}`).join("  ");
    if (esito.perse.length > 0) annuncia("zaino pieno, perso qualcosa", "#c0705f");
    else if (esito.avanzate.length > 0) annuncia("zaino pieno: il resto è per terra", "#c9b189");
    else if (elenco) annuncia(elenco, "#9ec97e");
    // Una pianta selvatica fuori stagione non dà niente, e va detto: un gesto
    // muto sembra un tasto rotto.
    else annuncia("non c'era niente da prendere", "#c9b189");
  } else if (esito.tipo === "posa" || esito.tipo === "pavimenta") {
    suono.suona(POSA);
    annuncia(`posato: ${nomeDi(esito.cosa)}`, "#9ec97e");
  }
  if (esito.tipo === "macellazione") {
    suono.suona(COLPO_A_SEGNO); annuncia("macellazione: ancora " + esito.restano + " colpi", "#c9b189");
    chiasso.colpo();
  }
  if (esito.tipo === "macellato") {
    suono.suona(PRESO);
    const elenco = esito.presi.map(v => "+" + v.quante + " " + nomeDi(v.cosa)).join("  ");
    annuncia(elenco + (esito.resta ? " - il resto e sulla carcassa" : ""), "#9ec97e");
    if (esito.lavorato) chiasso.colpo();
  }
  avvisaUsura(esito.usura);
}

function avvisaUsura(usura) {
  if (!usura) return;
  // Il messaggio dice cosa è successo, il suono dice che è successo: è la
  // regola di tutto il gioco, e qui conta il doppio — un attrezzo si rompe nel
  // mezzo di un gesto, cioè mentre si sta guardando altro.
  if (usura.rotto) suono.suona(ROTTURA);
  annuncia(
    usura.rotto
      ? `${nomeDi(usura.cosa)}: rotto, vale come le mani nude`
      : `${nomeDi(usura.cosa)}: quasi rotto, ripara al banco`,
    "#c0705f"
  );
}

// --- ciclo ----------------------------------------------------------------

function completaSvenimento() {
  const rimasto = riposo.secondiDiSonno();
  if (rimasto <= 0 || salute.eMorto()) return false;
  pesca.interrompi();
  simulazione.avanza(rimasto, { eroe, alFreddo: () => freddo.tipo(eroe) });
  return true;
}

function aggiorna(passo) {
  let haDormito = false;
  const staminaIniziale = bisogni.livello("stanchezza");
  if (mondoFermo()) pesca.interrompi();
  // Il tempo non scorre mentre si sceglie cosa costruire: un menu che ti fa
  // arrivare la notte addosso mentre lo leggi è una punizione, non una sfida.
  if (!mondoFermo()) {
    haDormito = completaSvenimento();

    // Quello che si ha in mano lo decide lo zaino, non l'entità: le entità
    // stanno sotto le regole e non devono sapere cos'è un inventario. Lo
    // stesso vale per la forma fisica: quanto si è in forze è una regola.
    eroe.impugnato = CATALOGO[cosaInMano()]?.impugnato ?? null;
    eroe.fattoreVelocita = bisogni.fattoreVelocita() * meteo.fattoreVelocita(eroe);
    eroe.puoCorrere = bisogni.puoCorrere();
    for (const e of entita.tutte()) if (e.tipo === "infetto") e.fattoreMeteo = meteo.fattoreVelocita(e);
    entita.aggiorna(passo);

    // Il riparo prima del freddo, perché il freddo lo interroga: al chiuso il
    // calore resta dentro. Chiudere l'ultimo varco non si vede, quindi lo dice
    // il gioco — è la stessa ragione per cui dice "stai gelando" invece di
    // lasciarlo scoprire dalla barra della salute.
    const riparoCambiato = riparo.aggiorna(
      passo,
      Math.floor(eroe.px / TASSELLO),
      Math.floor(eroe.py / TASSELLO)
    );
    if (riparoCambiato.cambiato) {
      annuncia(riparo.alChiuso() ? "sei al chiuso" : "sei allo scoperto", "#c9b189");
    }

    for (const fine of fiamma.avanza(passo, cosaInMano(), casellaScelta)) {
      suono.suona(POSA);
      annuncia(fine.ancora ? `${nomeDi(fine.cosa)} consumata: ne accendi un'altra`
        : `${nomeDi(fine.cosa)} si è spenta`, "#c9b189");
    }

    const primaGelava = gelando;
    const primaVuoti = new Set(bisogni.vuoti());
    simulazione.avanza(passo, {
      eroe,
      corre: eroe.correndo, siMuove: eroe.inMovimento,
      alFreddo: () => freddo.tipo(eroe),
    });
    haDormito = completaSvenimento() || haDormito;
    for (const vuoto of bisogni.vuoti()) {
      if (vuoto !== "stanchezza" && !primaVuoti.has(vuoto)) {
        annuncia(AVVISI_BISOGNI[vuoto], "#c0705f");
        diario.scrivi(AVVISI_BISOGNI[vuoto], "#c0705f");
      }
    }
    gelando = freddo.tipo(eroe);
    if (gelando && gelando !== primaGelava) {
      suono.suona(GELO);
      // "Una fiamma" era vero finché bastava la torcia. Adesso scaldano solo
      // il fuoco per terra e la stanza con un focolare, e un messaggio che
      // dice una cosa che non funziona più è peggio di nessun messaggio.
      //
      // E i due freddi si dicono diversi, perché si risolvono diversi: dal
      // gelo ci si ripara col fuoco, dal bagnato ci si asciuga — che è sempre
      // un fuoco, ma prima bisogna smettere di prendere acqua.
      annuncia(
        gelando === "bagnato" ? "sei fradicio: asciugati" : "stai gelando: serve un fuoco",
        "#8fa8d8"
      );
    }

    // Il chiasso dopo il movimento, perché dipende da come ci si è appena
    // mossi; le decisioni degli infetti dopo il chiasso, perché lo ascoltano.
    // Il morso invece si raccoglie dopo che si sono mossi loro: è l'unico
    // momento in cui si sa se il braccio è arrivato.
    chiasso.avanza(passo, { corre: eroe.correndo, siMuove: eroe.inMovimento });
    const visto = infetti.decidi(passo, eroe, {
      luceInMano: Boolean(CATALOGO[cosaInMano()]?.luce),
    });
    const selvatici = fauna.aggiorna(passo, eroe);
    if (selvatici.allerta) annuncia(selvatici.allerta, "#c9b189");
    if (selvatici.attacchi > 0) { lampoDanno = DURATA_LAMPO; suono.suona(MORSO); }
    infetti.sgomitano();
    // Anche le bestie, e dopo di loro: si sono mosse tutte, adesso si guarda
    // chi è finito dentro chi.
    fauna.sgomitano(eroe);
    polli.aggiorna(passo, eroe);
    const morsi = infetti.raccogliIMorsi(eroe);
    if (morsi.morsi > 0) {
      giocatore.morso(eroe);
      lampoDanno = DURATA_LAMPO;
      suono.suona(MORSO);
    }
    // Quello che non arriva addosso a te arriva addosso a quello che hai messo
    // in mezzo. Si raccoglie qui, accanto ai morsi, perché è la stessa cosa:
    // un braccio che ha trovato qualcosa.
    for (const colpo of infetti.raccogliGliSfondamenti()) {
      const tono = 0.9 + impronta(colpo.tx, colpo.ty, 0x5c01f0) * 0.22;
      suono.suona(colpoDi("pietra", colpo.ceduto), { tono });
      colpito = { tx: colpo.tx, ty: colpo.ty, resta: DURATA_TREMOLIO };
      scheggie.sparge(
        colpo.tx * TASSELLO + TASSELLO / 2,
        colpo.ty * TASSELLO + TASSELLO / 2,
        colpo.ceduto ? 26 : 12,
        colpo.scheggie,
        colpo.ceduto ? 1.5 : 1
      );
      if (colpo.ceduto) { annuncia("hanno sfondato", "#c0705f"); diario.scrivi("hanno sfondato", "#c0705f"); }
    }

    if (morsi.infettato) { annuncia("la ferita è sporca", "#9d7fb0"); diario.scrivi("la ferita è sporca: sei infetto", "#9d7fb0"); }
    else if (visto.appenaVisto && morsi.morsi === 0) annuncia("qualcosa ti ha visto", "#c0705f");

    // L'udito dopo che tutti si sono mossi, perché quello che si sente dipende
    // da dove sono adesso. È l'altra metà di chiasso.js — quello misura quanto
    // lontano ti si sente, questo cosa ti arriva — e sta qui, dentro il giro
    // del mondo fermo, per una ragione che conta: il tempo saltato (una scheda
    // in secondo piano, una notte dormita) non passa da qui, quindi tornare
    // dopo mezz'ora non spara mezz'ora di passi in un fotogramma.
    const pescato = pesca.aggiorna(passo, eroe, cosaInMano(), casellaScelta);
    if (pescato?.tipo === "pescato") { suono.suona(FATTO); annuncia("preso un pesce: arrostiscilo al fuoco", "#9ec97e"); }
    if (pescato?.usura) avvisaUsura(pescato.usura);
    if (pescato?.tipo === "pescaInterrotta") annuncia(pescato.motivo, "#c9b189");
    udito.avanza(passo, eroe);

    scheggie.aggiorna(passo);
    // Si tiene aggiornata anche da spenta: scorrerla costa due centesimi di
    // millisecondo, ricostruirla da zero quasi trenta. Meglio pagare sempre
    // il poco che pagare il molto ogni volta che la si riaccende.
    minimappa.aggiorna(eroe);

    // Dove si è passati resta segnato. Il disegno del settore nuovo si fa
    // subito, nel fotogramma in cui lo si scopre — sedici valutazioni di
    // rumore — così premere TAB non calcola niente.
    const scoperti = esplorato.segna(eroe);
    if (scoperti.length > 0) mappaGrande.aggiungi(scoperti);
    const luogo = mappa.luogoIn(Math.floor(eroe.px / TASSELLO), Math.floor(eroe.py / TASSELLO), 3);
    const chiaveLuogo = luogo ? `${luogo.tx0},${luogo.ty0}` : null;
    // I mulini del selvatico hanno un'altra scritta (M7.18.70): sono quelli
    // del grano antico, e chi ci arriva deve capirlo da quello che legge.
    const iscrizione = luogo && granoAntico.custodito(luogo, luogo.tx0, luogo.ty0) ? ISCRIZIONE_DEL_GRANO : luogo?.iscrizione;
    if (chiaveLuogo && chiaveLuogo !== luogoAttuale) annuncia(luogo.nome, luogo.unico ? "#f0c95a" : "#c9b189", iscrizione);
    // Un orto a cui si arriva finisce sulla mappa con le sue piante (M7.18.40).
    if (luogo?.luogo === "orto") esplorato.segnaOrto(luogo);
    luogoAttuale = chiaveLuogo;

    // Il confine di una fascia di distanza (M7.18.61): il nome e le sue
    // regole, dette nel momento in cui cominciano a valere. Dopo il luogo,
    // così passando un confine proprio sulla soglia di una casa vince la
    // regola, che è quella che serve sapere.
    const txEroe = Math.floor(eroe.px / TASSELLO), tyEroe = Math.floor(eroe.py / TASSELLO);
    const fascia = fasciaAttuale === null ? fasce.diTassello(txEroe, tyEroe) : fasce.dopoIlPasso(txEroe, tyEroe, fasciaAttuale);
    if (fasciaAttuale !== null && fascia !== fasciaAttuale) {
      annuncia(fasce.FASCE[fascia].nome, fasce.FASCE[fascia].colore, fasce.FASCE[fascia].avviso);
    }
    fasciaAttuale = fascia;

    if (colpito) {
      colpito.resta -= passo;
      if (colpito.resta <= 0) colpito = null;
    }
    if (lampoDanno > 0) lampoDanno -= passo;
  }

  // Un controllo solo, e fuori dal giro del mondo. La salute può arrivare a
  // zero in tre modi — un passo di gioco, una notte dormita, un'assenza — e
  // ognuno dei tre sta in un posto diverso: chiedere qui "sei morto?" invece
  // di far rispondere a ognuno era l'unico modo di non lasciarne fuori uno.
  // Il terzo, il sonno, era già sfuggito una volta scrivendolo.
  if (salute.eMorto() && mortoDi === null) muori(salute.causaDellaMorte());

  if (!haDormito) leggiComandi(passo);
  azioneCorrente = mondoFermo() ? null : azioni.azionePossibile(eroe, cosaInMano(), casellaScelta);
  // Quello che farebbe la X, chiesto dove si chiede quello che farebbe la
  // barra: sono due tasti che guardano lo stesso tassello, e tenerli in due
  // momenti diversi del fotogramma vorrebbe dire due risposte diverse.
  smontaggioCorrente = mondoFermo() ? null : azioni.smontaggioPossibile(eroe, cosaInMano());

  if (messaggio) {
    messaggio.vita -= passo / messaggio.durata;
    if (messaggio.vita <= 0) messaggio = null;
  }

  // Il ferro si impara avendolo nello zaino la prima volta (M7.18.72), da
  // qualunque parte arrivi: un carro, una cassa, un mucchio lasciato per
  // terra. Dalla cassa lo dice già lo spostamento (vedi sopra); qui si
  // prendono tutti gli altri, e la notizia si mette in fila dietro a quella
  // del raccolto invece di cancellarla — "+2 rottami" prima, poi cosa sono.
  if (iniziale === null && mortoDi === null && inventario.quante("rottami") > 0 && impara("rottami")) {
    const scoperta = scopertaDi("rottami");
    diario.scrivi(scoperta.diario, scoperta.colore);
    inFila.push(scoperta);
  }

  // La prossima notizia in fila (M7.18.72), quando lo schermo è libero e il
  // mondo va: dietro a un pannello aperto non la leggerebbe nessuno.
  if (inFila.length > 0 && !messaggio && !mondoFermo()) {
    const notizia = inFila.shift();
    annuncia(notizia.testo, notizia.colore, notizia.sotto ?? null);
  }

  // La leggenda del grano antico (M7.18.70), una volta per partita: a una
  // partita nuova, e a una salvata prima che il grano esistesse. Aspetta lo
  // schermo libero, come la canicola: arriva dopo quello che c'era da dire.
  if (iniziale === null && !mondoFermo() && !messaggio && inFila.length === 0 && granoAntico.daRaccontare()) {
    granoAntico.racconta();
    diario.scrivi(granoAntico.RACCONTO, "#f0c95a");
    annuncia(granoAntico.ANNUNCIO.testo, "#f0c95a", granoAntico.ANNUNCIO.sotto);
  }

  // A cosa serve (M7.18.69): quando in mano arriva una cosa diversa — una
  // casella scelta, o una cosa nuova nella casella scelta — il cartellino ne
  // dice il nome e l'uso. Si guarda la cosa e non il numero della casella:
  // mangiare una bacca da una pila di bacche non lo riaccende.
  const inMano = cosaInMano();
  if (inMano !== inManoPrima) {
    inManoPrima = inMano;
    cartellino = inMano ? { cosa: inMano, vita: 1 } : null;
  } else if (cartellino) {
    cartellino.vita -= passo / DURATA_CARTELLINO;
    if (cartellino.vita <= 0) cartellino = null;
  }

  const resoconto = simulazione.resoconto();
  const arrivata = vestiLaValle();

  // Le notizie (M7.18.64): tutte, e non più una sola. La più grave si
  // annuncia subito; da M7.18.72 le altre si mettono in fila e passano una
  // dopo l'altra, invece di contarsi nella seconda riga. Vanno tutte nel
  // diario (vedi diario.js, dove sta la catena con il suo ordine).
  //
  // Il risveglio di soprassalto in cima, perché è un pericolo adesso. Il
  // resoconto del sonno in fondo: se nella notte è successo qualcosa, si
  // vede quello, e "dormito otto ore" aspetta nel diario.
  //
  // La canicola (M7.18.42) una volta al giorno, e solo a schermo libero: se
  // c'è già un messaggio, o una fila, aspetta che sia letto invece di
  // cancellarlo.
  const canicola = meteo.evento() === "canicola" && canicolaDetta !== tempo.giornoCorrente() && !messaggio && inFila.length === 0
    && orto.quante() > 0;
  if (canicola) canicolaDetta = tempo.giornoCorrente();
  const notizie = [
    ...(avvisoRisveglio?.urgente ? [avvisoRisveglio] : []),
    ...diario.notizie(resoconto, { arrivata, arrivo: ARRIVO[arrivata] ?? null, canicola }),
    ...(resoconto.risvegliForzati > 0 && !salute.eMorto()
      ? [{ testo: "sei svenuto: hai dormito 2 ore sul posto (+25% stamina)", colore: "#c9b189" }] : []),
    ...(avvisoRisveglio && !avvisoRisveglio.urgente ? [avvisoRisveglio] : []),
  ];
  avvisoRisveglio = null;
  for (const n of notizie) diario.scrivi(n.testo, n.colore);

  // Lo stremo davanti alle notizie, perché non deve essere coperto: fra
  // un'ora si sviene, ed è la cosa da sapere adesso. Le notizie aspettano in
  // fila dietro di lui.
  const stremo = staminaIniziale > 0 && bisogni.livello("stanchezza") === 0 && !salute.eMorto();
  if (stremo) diario.scrivi(AVVISI_BISOGNI.stanchezza, "#c0705f");
  const daDire = [...(stremo ? [{ testo: AVVISI_BISOGNI.stanchezza, colore: "#c0705f" }] : []), ...notizie];
  if (daDire.length > 0) {
    const [prima, ...altre] = daDire;
    annuncia(prima.testo, prima.colore, prima.sotto ?? null);
    inFila.push(...altre);
  }

  // Il salvataggio dell'alba, e proprio qui: dopo che il giorno ha fatto i
  // suoi conti — l'orto cresciuto, i fuochi spenti, la stagione girata — così
  // una partita ripresa non li rifà e non li salta.
  //
  // Mai dalla schermata iniziale: lì la partita non è ancora cominciata, e
  // scriverla vorrebbe dire mettere una valle vuota nella casella dell'alba —
  // e in rete — al posto di quella che si stava per caricare. Il collaudo di
  // M7.18.5 l'ha visto succedere scorrendo le stagioni.
  //
  // E mai in esplora (M7.18.62): girare la mappa da immortali non deve
  // sovrascrivere la casella dell'alba, né la copia in rete, della partita
  // vera — nemmeno quando la si è caricata per esplorarla.
  if (!ESPLORA && iniziale === null && !salute.eMorto() && tempo.giornoCorrente() > albaScritta && tempo.oraCorrente() >= tempo.ALBA_PIENA) {
    albaScritta = tempo.giornoCorrente();
    const istantanea = salvataggio.istantanea(eroe, casellaScelta);
    const esito = salvataggio.scrivi(salvataggio.ALBA, istantanea);
    fallaSalire(istantanea);
    // Il fallimento si dice sempre, la riuscita solo se non copre altro: il
    // campo morto stanotte conta più della conferma di una cosa che doveva
    // funzionare, e nella schermata della partita l'ora della casella si vede.
    if (!esito.ok) annuncia(esito.perche, "#c0705f");
    else if (!messaggio && inFila.length === 0) annuncia("salvato all'alba", "#8fa8d8");
  }

  mappa.precuociVicini();

  // La camera insegue con un ritardo: seguire di colpo rende ogni cambio di
  // direzione uno strattone. Il fattore è tarato per recuperare quasi tutto in
  // un decimo di secondo — abbastanza da ammorbidire, troppo poco da notare.
  const inseguimento = 1 - Math.exp(-12 * passo);
  const bersaglioX = eroe.px - schermo.LARGHEZZA / 2;
  const bersaglioY = eroe.py - schermo.ALTEZZA / 2;
  schermo.camera.x += (bersaglioX - schermo.camera.x) * inseguimento;
  schermo.camera.y += (bersaglioY - schermo.camera.y) * inseguimento;

  comandi.finePasso();
}

// Una sola lista per tutto ciò che sta in piedi sul terreno, riusata a ogni
// fotogramma. Alberi ed entità finiscono qui insieme proprio perché l'ordine di
// disegno dipende solo da dove ha i piedi ciascuno, non da cosa è.
const inPiedi = [];

function disegna() {
  // La carta sta su un canvas suo, sopra il gioco: chiusa la mappa la si
  // nasconde per prima cosa, così niente di quello che segue la può lasciare
  // incollata allo schermo (M7.18.60.2).
  if (!mappaAperta) mappaGrande.nascondi();
  schermo.pulisci("#0d0f12");

  // Due fotogrammi al secondo per le fiamme: di più le farebbe sfarfallare,
  // di meno le farebbe sembrare rotte.
  const fotogramma = Math.floor(performance.now() / 500);
  const oggetti = mappa.disegnaTerreno(fotogramma);

  inPiedi.length = 0;
  for (const o of oggetti) inPiedi.push(o);
  // Da M7.18.52 bestie e polli brucano e beccano col tempo vero, come il fumo.
  const adesso = performance.now() / 1000;
  for (const e of [...entita.daDisegnare(), ...fauna.daDisegnare(adesso), ...polli.daDisegnare(adesso)]) {
    if (schermo.visibile(e.x, e.y, e.sprite.width, e.sprite.height)) inPiedi.push(e);
  }
  // Chi ha i piedi più in basso è più vicino a chi guarda, quindi va disegnato
  // per ultimo. È tutta la profondità che serve a una vista dall'alto 3/4.
  inPiedi.sort((a, b) => a.base - b.base);

  // Gli effetti (M7.18.44) contano in secondi veri: il fumo sale e la
  // fiamma trema anche a gioco fermo.
  const p = schermo.pennello();
  const camera = schermo.camera;
  const secondi = performance.now() / 1000;
  const luce = tempo.luceAmbiente();
  // La luna (M7.18.54) è solo per gli occhi: la luce del sole, quella che
  // decide quanti infetti escono, resta "luce".
  const chiaroDiLuna = luna.luceAdesso();
  raccogliLumi();
  // Il vento (M7.18.46): uno solo per tutta la vista, a raffiche.
  const aria = effetti.vento(secondi, meteo.evento());
  const stagione = stagioni.stagioneCorrente();
  effetti.aggiorna(secondi, lumi, { piove: meteo.evento() === "pioggia", aria, alberi: inPiedi, stagione });
  // I ciuffi d'erba e le ombre per terra, prima di tutto quello che ci sta
  // in piedi sopra: l'ombra cade anche sull'erba.
  // La riva (M7.18.49): schiuma e terra bagnata, sotto tutto quello che sta in piedi.
  effetti.disegnaRiva(p, camera, secondi, mappa.rivaDi, mappa.gelato());
  // Il prato libero lo decide mappa.js: niente sopra, nemmeno il pavimento.
  effetti.disegnaCiuffi(p, camera, secondi, aria, stagione, mappa.pratoLibero);
  // La neve posata (M7.18.55): sopra l'erba, sotto tutto quello che sta in piedi.
  if (effetti.attivi()) {
    atmosfera.disegnaNevePosata(p, cielo.neveAPosa(tempo.giornoCorrente(), tempo.oraCorrente()),
      copribileDiNeve, atmosfera.tasselliCoperti(riparo.stanza()));
  }
  effetti.disegnaOmbre(p, inPiedi, camera, tempo.oraCorrente(), luce, chiaroDiLuna);

  // Chi piega col vento lo disegnano gli effetti, a fasce; il resto come sempre.
  for (const cosa of inPiedi) {
    const x = cosa.x + tremolioDi(cosa);
    if (!effetti.disegnaMosso(p, cosa, x, camera, secondi, aria)) schermo.disegna(cosa.sprite, x, cosa.y);
  }

  const lenza = pesca.stato();
  if (lenza) {
    const p = schermo.pennello(), q = schermo.inquadratura();
    const x = Math.round((lenza.tx + 0.5) * TASSELLO - q.sinistra);
    const y = Math.round((lenza.ty + 0.5) * TASSELLO - q.sopra + Math.sin(lenza.trascorsi * 3));
    p.save(); p.lineWidth = 1; p.strokeStyle = "#d9e8e8";
    p.beginPath(); p.moveTo(Math.round(eroe.px-q.sinistra),Math.round(eroe.py-q.sopra-12));
    p.lineTo(x,y); p.stroke();
    p.fillStyle = "#e0913a"; p.fillRect(x-1,y-2,2,3);
    p.fillStyle = "#d9e8e8"; p.fillRect(x-1,y+1,2,1); p.restore();
  }

  // Prima del buio, così di notte anche le scheggie si spengono con tutto il
  // resto invece di brillare sopra l'oscurità come scintille. Il fumo e
  // l'acqua che luccica per la stessa ragione, e il colore dell'ora sopra
  // tutto il mondo ma sotto il buio, che ha già la sua tinta.
  scheggie.disegna();
  effetti.disegnaFumo(p, camera);
  effetti.disegnaFoglie(p, camera);
  effetti.disegnaLuccichii(p, camera, secondi, { ora: tempo.oraCorrente(), stagione: stagioni.stagioneCorrente() }, eAcqua);
  atmosfera.disegna(p, meteo.evento(), tempo.giornoCorrente()*tempo.SECONDI_PER_GIORNO + tempo.oraCorrente()/24*tempo.SECONDI_PER_GIORNO, riparo.stanza(),
    { aria, eAcqua, effetti: effetti.attivi() });
  // La foschia dell'alba e il cielo coperto (M7.18.55), prima del colore
  // dell'ora e del buio: sono aria, non luce.
  if (effetti.attivi()) {
    atmosfera.disegnaFoschia(p, secondi, cielo.foschia(tempo.giornoCorrente(), tempo.oraCorrente()), aria);
    atmosfera.disegnaCieloCoperto(p, cielo.coperto(tempo.giornoCorrente()) ? luce : 0);
  }
  effetti.disegnaColoreDellOra(p, tempo.oraCorrente());
  // Il lampo del temporale: per un istante il buio si ritira e si vede tutta
  // la valle, poi un velo bianco leggero sopra. Il tuono arriva dopo.
  const lampo = lampoAdesso(secondi);
  disegnaBuio(secondi, chiaroDiLuna, lampo);
  atmosfera.disegnaLampo(p, lampo);
  // I riflessi della luna sull'acqua sopra il buio: sono luce.
  effetti.disegnaRiflessiLunari(p, camera, secondi, { luna: chiaroDiLuna, luce }, eAcqua);
  // Dopo il buio quello che ha luce sua: il calore dei fuochi, le scintille,
  // le lucciole.
  effetti.disegnaBagliori(p, camera, lumi, luce, secondi);
  effetti.disegnaScintille(p, camera);
  effetti.disegnaLucciole(p, camera, secondi, {
    stagione, luce, alChiuso: riparo.alChiuso(), piove: meteo.evento() === "pioggia",
  });
  // Dopo il buio e prima dell'interfaccia: il lampo è una cosa che succede
  // nel mondo, non un cartello sul vetro, quindi la notte non lo spegne ma i
  // pannelli gli stanno sopra.
  hud.disegnaDanno(schermo.pennello(), lampoDanno / DURATA_LAMPO);
  disegnaInterfaccia();

  if (!diagnostica.hidden) aggiornaDiagnostica();
}

// Lo scarto orizzontale di ciò che è stato appena colpito. Oscilla in fretta
// e si spegne: è la stessa figura che fa una corda pizzicata.
//
// Due sorgenti, perché adesso ci sono due cose che si possono colpire. Le
// cose del mondo stanno su un tassello e il tremolio le trova per coordinate;
// chi cammina non sta su nessun tassello e se lo porta addosso. Stessa
// oscillazione per entrambi: un colpo deve sentirsi uguale qualunque cosa
// abbia preso.
function tremolioDi(cosa) {
  if (cosa.sussulto > 0) {
    const quanto = cosa.sussulto / 0.18;
    return Math.round(Math.sin(cosa.sussulto * 90) * AMPIEZZA_TREMOLIO * quanto);
  }
  if (!colpito || cosa.tx !== colpito.tx || cosa.ty !== colpito.ty) return 0;
  const quanto = colpito.resta / DURATA_TREMOLIO;
  return Math.round(Math.sin(colpito.resta * 90) * AMPIEZZA_TREMOLIO * quanto);
}

// Le luci in vista, raccolte una volta per fotogramma: servono al buio e,
// da M7.18.44, al calore e alle scintille che ci stanno sopra.
function raccogliLumi() {
  lumi.length = 0;
  for (const luce of mappa.lumiVisibili()) lumi.push(luce);
  // La luce esce dalla fiamma disegnata in mano, non da un punto generico
  // sopra la testa: ora che la torcia si vede, la luce deve venire da lì.
  const luceInMano = CATALOGO[cosaInMano()]?.luce;
  if (luceInMano) {
    lumi.push({ x: eroe.impugnatura.x, y: eroe.impugnatura.y, inMano: true, ...luceInMano });
  }
}

// Il tremolio allarga e stringe il buco nel buio, non la luce vera: le
// regole — gli infetti che vedono la torcia in mano, il crepitio dei fuochi
// in udito.js — leggono il catalogo e le luci della mappa, non questo disegno.
// Il temporale (M7.18.55): il lampo si disegna, il tuono si mette in coda e
// suona quando è ora. Un tuono per lampo, e niente a effetti spenti.
let ultimoLampo = null;
let tuonoAlle = null;
let tuonoVicino = 1;
function lampoAdesso(secondi) {
  if (!effetti.attivi() || !cielo.temporaleAdesso(tempo.giornoCorrente(), tempo.oraCorrente())) {
    tuonoAlle = null;
    return 0;
  }
  const lampo = cielo.lampoDi(secondi);
  if (lampo.forza > 0 && lampo.numero !== ultimoLampo) {
    ultimoLampo = lampo.numero;
    tuonoAlle = lampo.inizio + lampo.tuonoDopo;
    tuonoVicino = lampo.vicino;
  }
  if (tuonoAlle !== null && secondi >= tuonoAlle) {
    suono.suona(TUONO, { volume: 0.6 + 0.4 * tuonoVicino, tono: 0.85 + 0.3 * (1 - tuonoVicino) });
    tuonoAlle = null;
  }
  return lampo.forza;
}

// Dove si posa la neve: erba, sterpaglia, terra e sabbia; non acqua, ghiaccio
// e roccia.
const TERRENI_DI_NEVE = new Set([TERRENO.ERBA, TERRENO.STERPAGLIA, TERRENO.TERRA, TERRENO.SABBIA]);
function copribileDiNeve(tx, ty) {
  return TERRENI_DI_NEVE.has(mappa.terrenoDi(tx, ty));
}

function disegnaBuio(secondi, chiaroDiLuna = 0, lampo = 0) {
  // Il lampo è solo disegno: la luce che leggono le regole resta quella.
  const luce = tempo.luceAmbiente();
  oscurita.disegna(schermo.pennello(), luce + (1 - luce) * 0.85 * lampo, tempo.tintaOscurita(chiaroDiLuna), lumi,
    (luce) => effetti.tremolio(luce, secondi), chiaroDiLuna);
}

// L'acqua che può luccicare: non quella gelata.
function eAcqua(tx, ty) {
  if (mappa.gelato()) return false;
  const t = mappa.terrenoDi(tx, ty);
  return t === TERRENO.ACQUA || t === TERRENO.ACQUA_BASSA;
}

// Quello che il pannello delle partite deve sapere per disegnarsi. Sta in una
// funzione perché lo si apre da due posti — dal gioco e dal titolo — e i due
// elenchi scritti a mano sarebbero il primo a restare indietro.
function datiDellaPartita() {
  return {
    voci: caselleDiSalvataggio(),
    modo: modoPartita,
    scelta: slotScelto,
    dalTitolo: caricaDalTitolo,
    rete: {
      configurata: sincronia.configurata(),
      codice: sincronia.codiceAttivo(),
      nuvola,
      conflitto,
      scrittura: scrittaInCorso,
      dalTitolo: caricaDalTitolo,
    },
  };
}

function disegnaInterfaccia() {
  const p = schermo.pennello();

  // La mappa prende lo schermo per sé e nient'altro viene disegnato. Le altre
  // schermate si sovrappongono al gioco perché quello che coprono resta utile
  // — l'orologio mentre si sceglie una ricetta dice se conviene ancora uscire
  // — ma qui no: sotto una mappa si legge una mappa, e barre e zaino
  // diventerebbero righe che si intravedono attraverso la carta.
  if (mappaAperta) {
    mappaGrande.disegna(p, eroe);
    return;
  }
  // La carta sta su un canvas suo (M7.18.39): chiusa la mappa, sparisce.
  mappaGrande.nascondi();

  // Lo stesso vale per la schermata iniziale: le barre piene e lo zaino vuoto
  // di una partita che non è cominciata non dicono niente. Sopra ci stanno
  // solo il pannello delle partite, se lo si è aperto per caricare, e i
  // messaggi, che dicono cosa è andato storto caricando.
  if (iniziale !== null) {
    if (iniziale === "comandi") {
      hud.disegnaComandi(p, "SPAZIO O ESC PER TORNARE");
      return;
    }
    hud.disegnaIniziale(p, {
      schermata: iniziale,
      riga: rigaIniziale,
      stagione: stagioni.STAGIONI[stagioneIniziale],
      versione: VERSIONE_MOSTRATA,
    });
    if (partitaAperta) hud.disegnaPartita(p, datiDellaPartita());
    hud.disegnaMessaggio(p, messaggio);
    return;
  }

  hud.disegnaBisogni(p, {
    salute: salute.livelloCorrente(),
    alFreddo: Boolean(gelando),
    infetto: salute.eInfetto(),
    inseguito: infetti.inseguono() > 0 || fauna.tutte().some(e => e.stato === "aggressivo"),
    esplora: ESPLORA,
  });
  hud.disegnaOrologio(p, {
    giorno: tempo.giornoCorrente(),
    orologio: tempo.orologio(),
    eNotte: tempo.eNotte(),
    stagione: stagioni.stagioneCorrente(),
    giornoNellaStagione: stagioni.giornoNellaStagione(),
    giorniPerStagione: stagioni.GIORNI_PER_STAGIONE,
    luna: luna.stanotte(),
  });
  // Il moltiplicatore è quello del gelo: il bagnato non ha gradini e resta a
  // uno, e mostrargli la scala di un'altra regola sarebbe un numero che mente.
  const scalaFreddo = gelando === "gelo"
    ? salute.moltiplicatoreFreddo(Boolean(addosso.dati()?.gradiniFermi) && !meteo.zuppo())
    : gelando ? 1 : 0;
  hud.disegnaMeteo(p, { evento: meteo.evento(), domani: meteo.evento(tempo.giornoCorrente()+1), bagnato: meteo.livelloBagnato(), freddo: scalaFreddo,
    temporale: cielo.temporale(tempo.giornoCorrente()), temporaleDomani: cielo.temporale(tempo.giornoCorrente() + 1),
    luna: { stanotte: luna.stanotte(), domani: luna.domani() } });
  hud.disegnaAzione(p, azioneCorrente);
  const lenza = pesca.stato();
  if (lenza) {
    // Una barra sopra lo zaino mostra l'attesa senza aggiungere comandi.
    const x = Math.floor(schermo.LARGHEZZA/2)-36, y = schermo.ALTEZZA-60;
    p.fillStyle = "#1d3a4a"; p.fillRect(x,y,72,4);
    p.fillStyle = "#abcdd7"; p.fillRect(x,y,Math.floor(72*lenza.trascorsi/pesca.ATTESA),4);
  }
  const barra = hud.disegnaZaino(p, casellaScelta);
  // Il promemoria dice "C COSTRUIRE", e con la cassa aperta "C" chiude: un
  // cartello che indica la porta sbagliata è peggio di nessun cartello.
  if (!cassaAperta) {
    hud.disegnaPromemoria(p, barra, cosaInMano(), casellaScelta, smontaggioCorrente);
  }
  // Solo a mondo libero: con un pannello aperto parla il pannello.
  if (!mondoFermo()) hud.disegnaCartellino(p, cartellino, { sopraAzione: Boolean(azioneCorrente) });
  hud.disegnaMessaggio(p, messaggio);
  if (minimappaVisibile) minimappa.disegna(p);
  if (ricetteAperte) hud.disegnaRicette(p, { scelta: ricettaScelta, alBanco, alFuoco });
  if (comandiAperti) hud.disegnaComandi(p, "H, ESC O SPAZIO PER CHIUDERE");
  if (diarioAperto) hud.disegnaDiario(p, { voci: diario.voci(), inizio: diarioInizio });
  if (cassaAperta) {
    hud.disegnaCassa(p, {
      contenuto: contenitori.contenutoDi(cassaAperta.tx, cassaAperta.ty),
      scelta: cassaScelta,
    });
  }
  if (partitaAperta) hud.disegnaPartita(p, datiDellaPartita());
  if (granoAnticoAperto) {
    hud.disegnaGranoAntico(p, {
      giorno: granoAntico.giornoDelRitorno() ?? tempo.giornoCorrente(),
      stagione: stagioni.stagioneCorrente(),
    });
  }
  // Ultima di tutte: copre anche lo zaino e la minimappa, che a quel punto non
  // sono più cose su cui si possa agire.
  if (mortoDi !== null) {
    hud.disegnaMorte(p, {
      causa: salute.CAUSE[mortoDi] ?? "",
      giorno: tempo.giornoCorrente(),
      stagione: stagioni.stagioneCorrente(),
      corpo,
    });
  }
}

// --- diagnostica ----------------------------------------------------------

const NOMI_TERRENO = ["acqua", "bassofondo", "sabbia", "erba", "sterpaglia", "roccia", "terra"];

// Detto una volta sola, quando la barra tocca il fondo: ripeterlo a ogni
// fotogramma sarebbe una sirena, non un avviso.
const AVVISI_BISOGNI = {
  fame: "hai fame",
  sete: "hai sete",
  stanchezza: "sei allo stremo: riposa, fra un'ora svieni",
};

function aggiornaDiagnostica() {
  const tx = Math.floor(eroe.px / TASSELLO);
  const ty = Math.floor(eroe.py / TASSELLO);
  diagnostica.textContent = [
    `fps      ${ciclo.fpsCorrenti()}  peggiore ${(ciclo.peggiorFotogramma() * 1000).toFixed(1)} ms`,
    `scala    ${+schermo.scalaCorrente().toFixed(3)}x  (${schermo.LARGHEZZA}x${schermo.ALTEZZA}, densità ${globalThis.devicePixelRatio || 1})`,
    `versione ${VERSIONE_MOSTRATA}`,
    `seme     ${SEME}`,
    `tassello ${tx}, ${ty}`,
    `fascia   ${fasce.diTassello(tx, ty)} ${fasce.FASCE[fasce.diTassello(tx, ty)].nome}  (${Math.round(fasce.distanzaDi(tx, ty))} tasselli da casa)`,
    `terreno  ${NOMI_TERRENO[mappa.terrenoDi(tx, ty)]}`,
    `bisogni  ${bisogni.ELENCO.map((n) => n[0] + " " + bisogni.livello(n).toFixed(2)).join("  ")}  velocità ${bisogni.fattoreVelocita().toFixed(2)}`,
    `salute   ${salute.livelloCorrente().toFixed(3)}  freddo ${gelando ?? "no"}  ${salute.eInfetto() ? "infetto" : "sano"}  ${mortoDi ? `morto ${mortoDi}` : "vivo"}`,
    `infetti  ${infetti.quanti()}  inseguono ${infetti.inseguono()}  chiasso ${chiasso.quanto()} (${Math.round(chiasso.raggio())}px)`,
    `ora      ${tempo.orologio()}  giorno ${tempo.giornoCorrente()}  luce ${tempo.luceAmbiente().toFixed(2)}  luna ${luna.stanotte().nome} ${luna.luceAdesso().toFixed(2)}`,
    `settori  ${mappa.settoriInMemoria()}  in piedi ${inPiedi.length}  lumi ${lumi.length}`,
    `scheggie ${scheggie.vive()}  figure ${giocatore.figureComposte()}`,
    `suono    ${suono.stato().livello}  contesto ${suono.stato().contesto}  voci ${suono.stato().vive}  emesse ${suono.stato().avviate}`,
    `minimappa ${minimappaVisibile ? "accesa" : "spenta"}  ricostruzioni ${minimappa.ricostruzioni()}`,
    `esplorato ${esplorato.quanti()} settori  atlante ridipinto ${mappaGrande.ridipinte()} volte`,
    `modifiche ${modifiche.quanti()}  colture ${orto.quante()}`,
  ].join("\n");
}

// Si accende con F3, oppure con "?diagnostica" nell'indirizzo: la seconda via
// esiste perché la verifica automatica apre la pagina e fotografa, e non ha
// modo di premere un tasto.
if (parametri.has("diagnostica")) diagnostica.hidden = false;

addEventListener("keydown", (evento) => {
  if (evento.key === "F3") {
    evento.preventDefault();
    diagnostica.hidden = !diagnostica.hidden;
  }
});

// Lo sblocco dell'audio, dentro il gesto vero.
//
// Chiuderlo dalla schermata d'apertura sembrava bastare, e su Chrome e Firefox
// basta: tengono l'attivazione dell'utente come uno stato appiccicoso, quindi
// una "resume()" chiamata più tardi va bene lo stesso. Ma quella chiamata non
// avviene dentro il gestore del tasto — comandi.js annota l'azione e finisce,
// e il gioco la legge un fotogramma dopo, dentro requestAnimationFrame — e
// WebKit è più severo: vuole la resume() nello stesso compito del gesto.
// Su Safari, e soprattutto su iPhone, il gioco sarebbe rimasto muto.
//
// Quindi lo sblocco sta anche qui, che è l'unico punto in cui si è davvero
// dentro il gesto. Sta in gioco.js e non in comandi.js perché questo è il
// modulo che possiede il DOM, e perché comandi.js è l'unico che sa cos'è una
// tastiera: non deve diventare anche l'unico che sa cos'è l'audio.
//
// "once" perché serve una volta sola, e pointerdown insieme a keydown perché
// il giorno che ci saranno i comandi su schermo il primo gesto sarà un dito.
for (const gesto of ["keydown", "pointerdown"]) {
  addEventListener(gesto, () => suono.sblocca(), { once: true, passive: true });
}

// --- avvio ----------------------------------------------------------------

schermo.prepara(quadro);
comandi.collega();
mappa.inizializza(SEME);

// I mucchi per terra si disegnano con l'icona di quello che contengono, ma la
// mappa non conosce il catalogo delle cose — le dipendenze vanno in un verso
// solo. Il collegamento si fa qui, che è il punto in cui è lecito conoscere
// entrambi i lati.
mappa.registraIconeMucchio(
  Object.fromEntries(Object.entries(CATALOGO).map(([id, voce]) => [id, voce.icona]))
);

// "?ora=22" comincia di notte, "?giorno=20" comincia d'inverno. Il seme, l'ora
// e il giorno nell'indirizzo rendono una situazione riproducibile: la stessa
// valle nello stesso momento dell'anno, ogni volta.
if (parametri.has("ora")) tempo.impostaOra(Number(parametri.get("ora")));
if (parametri.has("giorno")) tempo.impostaGiorno(Number(parametri.get("giorno")));
// L'alba di oggi conta come già passata se lo è: cominciando alle sette in
// punto non si deve scrivere un salvataggio automatico prima ancora di aver
// mosso un passo.
albaScritta = tempo.oraCorrente() >= tempo.ALBA_PIENA
  ? tempo.giornoCorrente()
  : tempo.giornoCorrente() - 1;

// Dopo il giorno e non prima: la valle si veste della stagione in cui si
// comincia, non di quella del primo giorno per poi cambiarsi al primo
// fotogramma annunciando un arrivo che non c'è stato.
vestiLaValle();

entita.registra(giocatore.TIPO, giocatore.aggiorna);
entita.registra(infetto.TIPO, infetto.aggiorna);
const partenza = doveSiComincia();
eroe = entita.aggiungi(giocatore.crea(partenza.px, partenza.py));
schermo.centraSu(eroe.px, eroe.py);

// Il mondo non aspetta chi guarda un'altra scheda. Il browser smette di
// chiamare il gioco — quello non si può impedire — ma il tempo passato si
// recupera al ritorno, ed è lo stesso meccanismo del dormire: l'orologio
// avanza, i bisogni calano, e il ciclo del cambio giorno fa crescere l'orto,
// spegnere i fuochi e girare le stagioni a ogni mezzanotte attraversata.
//
// Oltre il tetto il conto si ferma. Non è una gentilezza: recuperare mille
// giorni vorrebbe dire mille giri del ciclo del giorno, cioè una pagina
// bloccata per secondi, e a quel punto non cambierebbe più niente comunque —
// l'orto è morto da un pezzo e i bisogni sono a zero da un pezzo.
const ASSENZA_MASSIMA = 4 * 60 * 60; // quattro ore vere, cioè quarantotto giorni

// Senza questo si riparte con i tasti ancora premuti: chi cambia applicazione
// lascia il suo keyup dall'altra parte. E senza la seconda metà, una scheda in
// secondo piano continuerebbe a crepitare in sottofondo mentre si lavora.
ciclo.collegaSospensione(
  () => {
    pesca.interrompi();
    comandi.rilasciaTutto();
    suono.sospendi();
  },
  () => suono.riprendi()
);

// Il tempo che il ciclo non ha potuto simulare passo per passo. Arriva in
// blocco al primo fotogramma dopo un'assenza, e qui diventa mondo: l'orologio
// avanza, i bisogni calano, e il ciclo del cambio giorno fa crescere l'orto,
// spegnere i fuochi e girare le stagioni a ogni mezzanotte attraversata.
function recuperaIlTempoPerso(secondiSaltati) {
  pesca.interrompi();
  if (mondoFermo()) return;
  const secondi = simulazione.avanza(Math.min(secondiSaltati, ASSENZA_MASSIMA), {
    eroe,
    alFreddo: () => freddo.tipo(eroe),
  });

  // Si dice quanto è passato, perché tornare e trovare l'orto morto senza
  // sapere perché è la differenza fra una regola e un guasto. In giorni se
  // sono giorni, in ore se sono ore: "sei stato via 0 giorni" non è una
  // risposta.
  //
  // Sotto un'ora di gioco non si dice niente. Un intoppo di mezzo secondo
  // arriva qui come tutto il resto, e annunciarlo sarebbe rumore che insegna a
  // non leggere i messaggi.
  const ore = secondi / tempo.SECONDI_PER_GIORNO * 24;
  if (ore >= 24) {
    const giorni = Math.floor(ore / 24);
    annuncia(`sei stato via ${giorni} giorn${giorni === 1 ? "o" : "i"}`, "#c9b189");
  } else if (ore >= 1) {
    const tonde = Math.round(ore);
    annuncia(`sei stato via ${tonde} or${tonde === 1 ? "a" : "e"}`, "#c9b189");
  }
}
ciclo.avvia({ aggiorna, disegna, salto: recuperaIlTempoPerso });

// Il gioco si installa e funziona senza rete. Si registra dopo l'avvio e non
// prima: il service worker non serve a far partire la partita, e metterlo
// sulla strada del primo fotogramma la ritarderebbe senza motivo.
if ("serviceWorker" in navigator) {
  addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Senza funzionamento offline si gioca lo stesso: non è un errore da
      // mostrare a chi sta giocando.
    });
  });
}

// Segnale per la verifica automatica: senza, uno screenshot non distingue
// "il gioco non è partito" da "il gioco è partito ed è tutto nero".
document.documentElement.dataset.avviato = "si";

// Maniglia per il collaudo, solo con la diagnostica accesa: permette di
// leggere da fuori lo stato del gioco, che è l'unico modo di verificare
// movimento, urti e raccolta senza un paio d'occhi davanti allo schermo.
if (parametri.has("diagnostica")) {
  globalThis.ultimoRaccolto = {
    eroe: () => eroe,
    mappa,
    modifiche,
    schermo,
    ciclo,
    tempo,
    inventario,
    azioni,
    scheggie,
    giocatore,
    urti,
    scegliCasella: (i) => { casellaScelta = i; },
    // Per il collaudo "chiudere l'apertura" vuol dire cominciare subito una
    // partita nuova dal giorno in cui la pagina si è aperta — quello di
    // "?giorno=", se c'è — senza passare dai menu.
    chiudiApertura: () => { avviaNuovaPartita(tempo.giornoCorrente()); },
    schermataIniziale: () => iniziale,
    tremolio: () => (colpito ? { ...colpito } : null),
    messaggio: () => (messaggio ? messaggio.testo : null),
    // Le notizie in fila (M7.18.72): solo i testi, nell'ordine in cui
    // passeranno.
    inFila: () => inFila.map((n) => n.testo),
    minimappa,
    mappaGrande,
    esplorato,
    minimappaAccesa: () => minimappaVisibile,
    mappaAperta: () => mappaAperta,
    bisogni,
    salute,
    freddo,
    // Il meteo mancava, e serve: la pioggia è l'unica regola che si può solo
    // aspettare, quindi è quella che dai tasti veri si prova peggio senza una
    // maniglia per guardarla mentre succede.
    meteo,
    // Gli effetti di luce (M7.18.44), per confrontarli accesi e spenti.
    effetti,
    infetti,
    fauna,
    polli,
    addosso,
    infetto,
    chiasso,
    suono,
    udito,
    contenitori,
    // Le fasce di distanza (M7.18.61), per mettersi su un confine.
    fasce,
    // I fuochi lontani (M7.18.71), per andarci senza aspettarli.
    bivacchi,
    riparo,
    cassaAperta: () => (cassaAperta ? { ...cassaAperta } : null),
    ricetteAperte: () => ricetteAperte,
    ricettaScelta: () => ricettaScelta,
    alBanco: () => alBanco,
    cursoreCassa: () => cassaScelta,
    entita,
    eMorto: () => mortoDi,
    nuovoSuperstite,
    orto,
    stagioni,
    decadimento,
    ricrescita,
    ciclo,
    salvataggio,
    sincronia,
    comandi,
    apriPartita: (modo) => { partitaAperta = true; modoPartita = modo ?? "salva"; slotScelto = 0; },
    partitaAperta: () => partitaAperta,
  };
}
