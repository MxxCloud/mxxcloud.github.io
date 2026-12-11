// Gli infetti: quanti sono, da dove arrivano, cosa notano, quanto costano.
//
// L'entità sa camminare e colpire (vedi entita/infetto.js). Tutto il resto —
// il buio che li fa uscire, la vista, l'udito, il morso e l'infezione — è
// regola, e sta qui.
//
// Non stanno nel mondo e non stanno nel salvataggio. Il mondo è una funzione
// pura delle coordinate e le modifiche sono le eccezioni che il giocatore ha
// fatto: un infetto non è né l'una né l'altra cosa, è quello che c'è là fuori
// stanotte. Quindi non si contano, si incontrano — e ucciderne uno non ne
// toglie uno dal totale, come spegnere un temporale non toglie pioggia
// all'inverno. È una scelta, e ha un prezzo: combattere non è una strategia
// per ripulire la valle, è quello che si fa quando non si può più scappare.

import * as mappa from "../mondo/mappa.js";
import * as modifiche from "../mondo/modifiche.js";
import { OGGETTO } from "../mondo/generazione.js";
import * as schermo from "../motore/schermo.js";
import { vistaLibera, fattoreSuono } from "../mondo/ostacoli.js";
import * as entita from "../entita/entita.js";
import * as infetto from "../entita/infetto.js";
import * as urti from "../entita/urti.js";
import { generatore } from "../motore/casuale.js";
import * as tempo from "./tempo.js";
import * as chiasso from "./chiasso.js";
import * as salute from "./salute.js";
import * as campana from "./campana.js";
import * as bivacchi from "./bivacchi.js";
import * as fasce from "./fasce.js";

// Quanti al massimo, nel cuore della notte. Cinque è tarato su una cosa sola:
// devono bastare a rendere una traversata notturna una decisione, e non a
// rendere impossibile uscire. Con più di così l'unica strategia diventa non
// uscire mai, e una regola che toglie il gioco invece di complicarlo è una
// regola sbagliata.
const MASSIMI = 5;

// Escono col buio e basta. Non c'è un secondo concetto — tane, orde, un
// contatore di giorni — perché la frase da consegnare è una: di notte è
// pericoloso. La luce ambientale va da 0,1 (notte piena) a 1 (giorno pieno),
// e questa la ribalta: sopra questa soglia non ne esce nessuno.
const LUCE_SICURA = 0.62;

// Lontano da casa il buio è più affollato (M7.18.61, vedi fasce.js). I
// numeri di sopra sono quelli dei dintorni; ogni fascia dice quanti al
// massimo, sotto che luce escono, quanta vita in più e quanto più svelti.
//
// Nel selvatico la soglia è la luce piena: escono appena comincia a calare,
// dalle sette di sera alle sette del mattino, e la quota lineare ne dà uno al
// primo crepuscolo e quattro dove prima non ne usciva ancora nessuno. In
// pieno giorno restano zero anche lì: la frase "di giorno si è al sicuro" non
// cambia, cambia quanto dura il giorno.
//
// La lena resta sotto la corsa: chi insegue fa 62 pixel al secondo nei
// dintorni e 71 nel selvatico, contro i 92 di chi corre. Si scappa ancora,
// ma il fiato finisce prima.
const PER_FASCIA = [
  { massimi: MASSIMI, soglia: LUCE_SICURA, vita: 0, lena: 1 },
  { massimi: 6, soglia: LUCE_SICURA, vita: 0, lena: 1 },
  { massimi: 8, soglia: LUCE_SICURA, vita: 1, lena: 1.08 },
  { massimi: 10, soglia: 1, vita: 1, lena: 1.15 },
];

// Appaiono fuori dall'inquadratura e spariscono molto più in là. Mezza
// diagonale dello schermo è circa 220 pixel: sotto quella soglia uno
// comparirebbe davanti agli occhi, ed è il genere di cosa che si legge come
// un difetto anche quando è una regola.
const VICINO_MINIMO = 260;
const LONTANO_MASSIMO = 420;
const DIMENTICA_OLTRE = 620;

// A che distanza ti vedono. Al buio poco: sono occhi rotti, e il giocatore
// deve poter attraversare la notte stando zitto. Con una fiamma in mano è
// un'altra cosa — una torcia nel buio è un faro, e questo è il prezzo
// dell'unica cosa che d'inverno tiene caldo mentre si cammina.
const VISTA = 58;
const VISTA_CON_LUCE = 150;

// Una volta che ti ha addosso non si dimentica subito. Senza questo, bastava
// uscire di un pixel dal raggio per farlo tornare a vagare, e l'inseguimento
// diventava un lampeggio invece di una fuga.
const MEMORIA = 4;

// Quanto toglie un morso, e quanto spesso attacca (la ricarica sta
// nell'entità). Dodici centesimi: otto morsi uccidono, cioè si può sbagliare
// un incontro e scapparne vivi, ma non due.
const MORSO = 0.12;

// Uno su tre lascia qualcosa dentro. Non uno su uno: l'infezione è la cosa
// che costringe a tornare a casa, e se arrivasse a ogni graffio si
// smetterebbe di distinguerla dal danno.
const RISCHIO_INFEZIONE = 0.34;

const caso = generatore(0x1f3c7d);

let noti = 0;
let appenaVisto = false;

// --- popolazione ----------------------------------------------------------

function quantiVolerne(eroe) {
  const { massimi, soglia } = PER_FASCIA[fasce.diPixel(eroe.px, eroe.py)];
  const luce = tempo.luceAmbiente();
  if (luce >= soglia) return 0;
  // Da zero al massimo scendendo dalla soglia alla notte piena. Lineare come
  // la curva della luce, per lo stesso motivo: a questa scala una curva
  // morbida non si distingue e una lineare si impara.
  const quota = (soglia - luce) / (soglia - 0.1);
  return Math.round(massimi * Math.min(1, Math.max(0, quota)));
}

export function quanti() {
  let n = 0;
  for (const e of entita.tutte()) if (e.tipo === infetto.TIPO) n += 1;
  return n;
}

// Uno nuovo fra "da" e "a" pixel dal superstite, in un posto libero, o null.
function nasceFra(eroe, da, a) {
  // Trenta tentativi e poi si lascia perdere fino al prossimo giro: cercare
  // un posto libero all'infinito dentro un lago bloccherebbe la pagina.
  for (let prova = 0; prova < 30; prova += 1) {
    const angolo = caso() * Math.PI * 2;
    const distanza = da + caso() * (a - da);
    const px = eroe.px + Math.cos(angolo) * distanza;
    const py = eroe.py + Math.sin(angolo) * distanza;
    if (!urti.liberoIn(px, py)) continue;
    // Com'è fatto lo dice la fascia in cui nasce, non quella in cui ti
    // trova: uno nato lontano resta duro anche se ti segue verso casa.
    const { vita, lena } = PER_FASCIA[fasce.diPixel(px, py)];
    return entita.aggiungi(infetto.crea(px, py, { vita: infetto.VITA + vita, lena }));
  }
  return null;
}

function faiNascere(eroe) {
  return nasceFra(eroe, VICINO_MINIMO, LONTANO_MASSIMO) !== null;
}

// Quello che ti sveglia quando dormi all'aperto (M7.18.63, vedi sonno.js).
// Nasce appena fuori vista e viene dove sei: il richiamo è il posto in cui
// dormivi, e la memoria è lunga abbastanza da arrivarci — senza, al primo
// passo avrebbe dimenticato perché era venuto e si sarebbe messo a vagare.
const MEMORIA_DEL_RISVEGLIO = 6;

export function chiTiSveglia(eroe) {
  const e = nasceFra(eroe, VICINO_MINIMO, VICINO_MINIMO + 40);
  if (!e) return null;
  e.richiamo = { x: eroe.px, y: eroe.py };
  e.memoria = MEMORIA_DEL_RISVEGLIO;
  return e;
}

// Spariscono lontano dagli occhi, e col giorno. Mai in vista: uno che si
// dissolve davanti si legge come un guasto, e la regola vera — di giorno se
// ne vanno — la si capisce lo stesso perché all'alba non ce ne sono più.
function faiSparire(eroe, troppi) {
  const entitaVive = entita.tutte();
  let tolti = 0;
  for (let i = entitaVive.length - 1; i >= 0 && tolti < troppi; i -= 1) {
    const e = entitaVive[i];
    if (e.tipo !== infetto.TIPO) continue;
    const distanza = Math.hypot(e.px - eroe.px, e.py - eroe.py);
    if (distanza < VICINO_MINIMO) continue;
    entitaVive.splice(i, 1);
    tolti += 1;
  }
  // Quelli finiti troppo lontano se ne vanno comunque: senza, camminando in
  // linea retta se ne trascinerebbe dietro una coda infinita.
  for (let i = entitaVive.length - 1; i >= 0; i -= 1) {
    const e = entitaVive[i];
    if (e.tipo !== infetto.TIPO) continue;
    if (Math.hypot(e.px - eroe.px, e.py - eroe.py) > DIMENTICA_OLTRE) {
      entitaVive.splice(i, 1);
    }
  }
}

// --- percezione -----------------------------------------------------------

export function percepisci(e, passo, eroe, raggioChiasso, conLuce) {
  const distanza = Math.hypot(e.px - eroe.px, e.py - eroe.py);
  const vista = conLuce ? VISTA_CON_LUCE : VISTA;
  const vede = distanza <= vista && vistaLibera(e, eroe);
  const sente = raggioChiasso > 0 && distanza <= raggioChiasso && distanza <= raggioChiasso * fattoreSuono(e, eroe);
  if (vede) {
    if (!e.preda) appenaVisto = true;
    e.preda = eroe;
    e.ultimoVisto = { x: eroe.px, y: eroe.py };
    e.memoria = MEMORIA;
    e.richiamo = null;
    return;
  }
  // Un suono indica un posto, non concede di vedere attraverso una parete.
  if (sente) {
    e.preda = null;
    e.richiamo = { x: eroe.px, y: eroe.py };
    e.memoria = MEMORIA;
    return;
  }
  if (e.preda) {
    e.preda = null;
    e.richiamo = e.ultimoVisto ? { ...e.ultimoVisto } : null;
  }
  e.memoria = Math.max(0, (e.memoria ?? 0) - passo);
  if (e.memoria === 0) e.richiamo = null;
  // La campana (M7.18.57): chi non ha niente da inseguire va alla chiesa.
  if (!e.richiamo) e.richiamo = campana.richiamo();
  // E il fuoco di un bivacco lontano, di notte, chiama chi ha attorno
  // (M7.18.71): una luce in mezzo al nulla.
  if (!e.richiamo) e.richiamo = bivacchi.richiamo(e);
}

// --- il giro --------------------------------------------------------------

// Da chiamare prima di entita.aggiorna(): decide chi insegue cosa. Il morso
// invece si raccoglie dopo, perché è l'entità a deciderlo muovendosi.
export function decidi(passo, eroe, { luceInMano = false } = {}) {
  appenaVisto = false;

  const voluti = quantiVolerne(eroe);
  const adesso = quanti();
  if (adesso < voluti) faiNascere(eroe);
  else if (adesso > voluti) faiSparire(eroe, adesso - voluti);

  const raggioChiasso = chiasso.raggio();
  for (const e of entita.tutte()) {
    if (e.tipo !== infetto.TIPO) continue;
    percepisci(e, passo, eroe, raggioChiasso, luceInMano);
  }

  noti = 0;
  for (const e of entita.tutte()) if (e.tipo === infetto.TIPO && e.preda) noti += 1;
  return { appenaVisto };
}

// Quanto vicini si tollerano fra loro. Non si urtano come urtano gli alberi —
// sarebbe una folla che si incastra in un imbuto — ma si scansano quel tanto
// che basta a restare due sagome invece di una.
//
// Serve per una ragione che si vede e basta: senza, tre che inseguono
// arrivavano tutti nello stesso punto e si sovrapponevano al pixel. Misurato:
// due a distanza 10 e 11 dal superstite, cioè uno sopra l'altro. In un gioco
// in cui la decisione è "quanti ne ho addosso", saperne contare uno solo
// quando sono tre è la peggiore informazione possibile.
const DISTANZA_FRA_LORO = 13;

// Da chiamare dopo entita.aggiorna(), quando si sono già mossi tutti.
export function sgomitano() {
  const loro = [];
  for (const e of entita.tutte()) if (e.tipo === infetto.TIPO) loro.push(e);

  for (let i = 0; i < loro.length; i += 1) {
    for (let j = i + 1; j < loro.length; j += 1) {
      const a = loro[i];
      const b = loro[j];
      let dx = b.px - a.px;
      let dy = b.py - a.py;
      let distanza = Math.hypot(dx, dy);
      if (distanza >= DISTANZA_FRA_LORO) continue;

      // Perfettamente sovrapposti non c'è una direzione in cui separarli, e
      // dividere per zero li spedirebbe a coordinate non numeriche. Se ne
      // inventa una: da quale parte si scansino non conta, conta che lo
      // facciano.
      if (distanza < 0.001) {
        const angolo = caso() * Math.PI * 2;
        dx = Math.cos(angolo);
        dy = Math.sin(angolo);
        distanza = 1;
      }

      const spinta = (DISTANZA_FRA_LORO - distanza) / 2;
      const ux = (dx / distanza) * spinta;
      const uy = (dy / distanza) * spinta;
      // Passando da urti.muovi() e non scrivendo le coordinate a mano: uno
      // scansato dentro un albero sarebbe un infetto che attraversa i muri
      // mentre il superstite non può.
      urti.muovi(a, -ux, -uy);
      urti.muovi(b, ux, uy);
    }
  }
}

// Da chiamare dopo entita.aggiorna(): i morsi andati a segno diventano
// ferite. Restituisce quanti ne sono arrivati, perché l'interfaccia deve
// poter far lampeggiare lo schermo una volta per morso e non per fotogramma.
export function raccogliIMorsi(eroe) {
  let morsi = 0;
  let infettato = false;
  for (const e of entita.tutte()) {
    if (e.tipo !== infetto.TIPO || !e.colpo) continue;
    if (!eroe || Math.hypot(e.px - eroe.px, e.py - eroe.py) > 13 || !vistaLibera(e, eroe)) continue;
    morsi += 1;
    salute.ferita(MORSO, "infetti");
    // Il tiro si fa a morso avvenuto e non a incontro avvenuto: è il morso a
    // infettare, non la paura.
    // E solo se l'infezione si è presa davvero: in esplora (M7.18.62) non si
    // prende, e l'annuncio direbbe una cosa che non è successa.
    if (!salute.eInfetto() && caso() < RISCHIO_INFEZIONE && salute.infettati()) {
      infettato = true;
    }
  }
  return { morsi, infettato };
}

// --- quello che sfondano ---------------------------------------------------

// Quanti colpi regge quello che hai messo in mezzo, e cosa ne resta.
//
// Il muro non sparisce: diventa macerie, che non fermano nessuno. Quello che
// resta dopo una notte storta è un varco nella propria recinzione, non un buco
// nel nulla — e le macerie si spalano in un colpo e rendono una pietra, quindi
// rimettere a posto un muro sfondato costa una pietra delle tre. È la tassa
// della notte, e la pietra è l'unica cosa che non ricresce: per questo si
// torna al paese.
//
// Otto colpi e cinque, con la ricarica a 1,1 secondi: uno solo ci mette nove
// secondi a passare un muro, quattro insieme poco più di due. Una notte al
// chiuso costa qualche pietra, non l'accampamento — e restare svegli a
// rispondere costa meno che rifare la parete, il che è esattamente la scelta
// che questa tappa vuole mettere lì.
//
// Muro, porta e — da M7.18.16 — steccato e cancello, e nient'altro: sono le
// cose costruite apposta per stare sul passaggio. Una cassa o un banco messi di traverso fermano e non si
// rompono, ed è giusto così — costano tre volte tanto, e chi ha fatto quel
// conto sa già quello che sta facendo.
const SFONDABILI = {
  [OGGETTO.MURO]: { colpi: 8, diventa: OGGETTO.MURO_ROTTO, scheggie: ["e", "f", "d"] },
  [OGGETTO.PORTA]: { colpi: 5, diventa: OGGETTO.NESSUNO, scheggie: ["w", "h", "g"] },
  // Lo steccato e il cancello chiuso: legno leggero, tre colpi. Senza, un
  // recinto sarebbe un rifugio gratis contro la notte — fermerebbe chi ti
  // insegue senza aver speso una pietra. Serve a tenere fuori le bestie e
  // dentro gli animali, non a tenere fuori gli infetti.
  [OGGETTO.STECCATO]: { colpi: 3, diventa: OGGETTO.NESSUNO, scheggie: ["w", "h", "g"] },
  [OGGETTO.CANCELLO]: { colpi: 3, diventa: OGGETTO.NESSUNO, scheggie: ["w", "h", "g"] },
};

// Contro cosa sta spingendo. Non lo sa lui — un infetto non sa cos'è un muro —
// e non lo sa nemmeno urti.muovi(), che restituisce quanto si è mosso e non
// contro cosa. Si riprova la direzione in cui stava andando e poi i due assi
// separati, perché spingendo in diagonale contro una parete si è fermi su un
// asse e liberi sull'altro.
const AVANTI = 10;

function controCosaSpinge(e) {
  const { TASSELLO } = schermo;
  const bersaglio = e.preda ?? (e.richiamo && { px: e.richiamo.x, py: e.richiamo.y });
  if (!bersaglio) return null;
  const dx = bersaglio.px - e.px;
  const dy = bersaglio.py - e.py;
  const n = Math.hypot(dx, dy) || 1;
  const ux = dx / n;
  const uy = dy / n;
  // All'altezza del petto e non dei piedi: il riquadro d'urto è alto, e un
  // punto preso a terra cade nel tassello sbagliato quando si spinge da sotto.
  const alto = e.py - urti.ALTEZZA / 2;

  for (const [vx, vy] of [[ux, uy], [ux, 0], [0, uy]]) {
    if (vx === 0 && vy === 0) continue;
    const tx = Math.floor((e.px + vx * AVANTI) / TASSELLO);
    const ty = Math.floor((alto + vy * AVANTI) / TASSELLO);
    if (SFONDABILI[mappa.oggettoDi(tx, ty)]) return { tx, ty };
  }
  return null;
}

// Da chiamare dopo entita.aggiorna(), insieme ai morsi: i colpi andati sul
// muro diventano crepe. Restituisce dove sono arrivati e cosa è venuto giù,
// perché il gioco deve poterlo far vedere e sentire — un muro che si sfonda
// senza rumore è un muro che si scopre la mattina dopo.
export function raccogliGliSfondamenti() {
  const colpi = [];
  for (const e of entita.tutte()) {
    if (e.tipo !== infetto.TIPO || !e.sfonda || (!e.preda && !e.richiamo)) continue;
    const dove = controCosaSpinge(e);
    if (!dove) continue;

    const voce = SFONDABILI[mappa.oggettoDi(dove.tx, dove.ty)];
    const dati = modifiche.di(dove.tx, dove.ty) ?? {};
    // Lo stesso campo che conta le accettate sugli alberi: una cosa che regge
    // un tot di colpi è una cosa che regge un tot di colpi, e due contatori
    // per la stessa idea sarebbero due posti in cui sbagliarla.
    const quanti = (dati.colpi ?? 0) + 1;

    if (quanti < voce.colpi) {
      // Si annota e non si cambia il tassello: il muro è ancora un muro,
      // quindi il settore non va ricotto.
      mappa.annotaTassello(dove.tx, dove.ty, { ...dati, colpi: quanti });
      colpi.push({ ...dove, ceduto: false, scheggie: voce.scheggie });
    } else {
      mappa.cambiaTassello(dove.tx, dove.ty, { oggetto: voce.diventa });
      colpi.push({ ...dove, ceduto: true, scheggie: voce.scheggie });
    }
  }
  return colpi;
}

// Quanti ti stanno addosso adesso. Serve all'interfaccia: sapere di essere
// inseguiti è un'informazione che il buio nasconde, e nasconderla del tutto
// sarebbe ingiusto invece che teso.
export function inseguono() {
  return noti;
}

// --- combattimento --------------------------------------------------------

// A che distanza arriva il braccio del superstite. Un po' più lunga di quella
// dell'infetto: chi impugna qualcosa deve poter colpire per primo, altrimenti
// avere un'ascia non cambierebbe niente rispetto ad averla lasciata a casa.
const PORTATA_NOSTRA = 20;

const SCARTI = {
  su: [0, -1],
  giu: [0, 1],
  sinistra: [-1, 0],
  destra: [1, 0],
};

// Il più vicino davanti ai piedi. "Davanti" è un mezzo piano e non un
// tassello: gli infetti si muovono di frazioni di pixel e non stanno mai
// comodamente dentro una casella, quindi chiedere "che c'è sul tassello
// davanti" avrebbe mancato il bersaglio quasi sempre.
// "portata" arriva da fuori: da quanto lontano si colpisce lo decide quello
// che si ha in mano, e cosa si ha in mano è roba di regole/oggetti.js. Questo
// modulo sa solo che un numero c'è.
export function quelloDavanti(eroe, portata = PORTATA_NOSTRA) {
  const [dx, dy] = SCARTI[eroe.guarda] ?? SCARTI.giu;
  let migliore = null;
  let minima = Infinity;

  for (const e of entita.tutte()) {
    if (e.tipo !== infetto.TIPO) continue;
    const vx = e.px - eroe.px;
    const vy = e.py - eroe.py;
    const distanza = Math.hypot(vx, vy);
    if (distanza > portata || distanza >= minima || !vistaLibera(eroe, e)) continue;
    // Deve stare dalla parte in cui si guarda. Il prodotto scalare con la
    // direzione dello sguardo è positivo solo in quel mezzo piano — e per chi
    // è praticamente addosso si lascia perdere il controllo, perché a due
    // pixel di distanza "davanti" non vuol dire più niente.
    if (distanza > 6 && vx * dx + vy * dy <= 0) continue;
    migliore = e;
    minima = distanza;
  }
  return migliore;
}

// Restituisce se è caduto, perché chi chiama deve poterlo raccontare in modo
// diverso: un colpo che va a segno e uno che finisce il lavoro non sono lo
// stesso gesto.
export function colpisci(e, danno) {
  e.vita -= danno;
  e.sussulto = 0.18;
  // Non serve dirgli di voltarsi: chi lo colpisce gli è a venti pixel, cioè
  // ben dentro il raggio della vista, e al passo dopo percepisci() glielo
  // mette addosso da sé. Scriverlo qui sarebbe la stessa regola in due posti.
  if (e.vita > 0) return { caduto: false };

  const tutte = entita.tutte();
  const dove = tutte.indexOf(e);
  if (dove >= 0) tutte.splice(dove, 1);
  return { caduto: true };
}

export function svuota() {
  const tutte = entita.tutte();
  for (let i = tutte.length - 1; i >= 0; i -= 1) {
    if (tutte[i].tipo === infetto.TIPO) tutte.splice(i, 1);
  }
  noti = 0;
}

