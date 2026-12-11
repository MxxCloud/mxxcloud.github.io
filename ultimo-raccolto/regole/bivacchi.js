// I fuochi lontani (M7.18.71): fumo all'orizzonte.
//
// Con il grano antico la partita ha un obiettivo lungo; mancavano le ragioni
// brevi per muoversi, quelle che fanno un giorno diverso dall'altro. Adesso,
// ogni quattro o cinque giorni, una mattina c'è del fumo all'orizzonte: lontano,
// nelle terre lontane o nel selvatico, qualcuno si era accampato ed è sparito.
// Il fuoco brucia ancora per tre giorni, accanto c'è un giaciglio e una cassa
// di provviste da viaggio — più ricca quanto più è lontano, con le stesse leve
// delle case (vedi contenitori.js). Quando il fuoco si spegne resta la fossa con
// la cenere, e nient'altro: chi non è arrivato in tempo l'ha persa.
//
// E il fuoco, di notte, chiama gli infetti che ha attorno, come la campana
// della chiesa: è una luce in mezzo al nulla. Conviene arrivarci di giorno.
//
// Le regole dette prima: la notizia del mattino dice da che parte e in che
// fascia, la mappa lo segna con i giorni che restano, e il diario lo tiene.
//
// Uno alla volta, e si tira a caso come il tempo (vedi meteo.js): due partite
// della stessa valle non hanno gli stessi fuochi. Quello acceso va nel
// salvataggio; le sue tre cose stanno nelle modifiche, segnate "bivacco".
import { OGGETTO, TERRENO } from "../mondo/generazione.js";
import * as mappa from "../mondo/mappa.js";
import * as modifiche from "../mondo/modifiche.js";
import { TASSELLO } from "../motore/schermo.js";
import * as tempo from "./tempo.js";
import * as fasce from "./fasce.js";
import * as contenitori from "./contenitori.js";

// Una notte senza fuochi su due e mezzo ne accende uno: con i tre giorni che
// dura, uno ogni quattro o cinque giorni.
export const PROBABILITA = 0.6;
export const GIORNI = 3;

// Dove: le terre lontane e il selvatico, metà e metà. Nel selvatico non oltre
// i mille tasselli: un fuoco che nessuno può raggiungere non è un invito.
export const FASCE_DEL_FUOCO = [2, 3];
const FINO_AL_SELVATICO = 1000;

// Mai sotto gli occhi: un fuoco che si accende a due passi da dove sei non è
// fumo all'orizzonte, è un trucco.
const LONTANO_DA_TE = 40;

// Fin dove chiama gli infetti, di notte. Quaranta tasselli, come la campana
// si sente: chi ne ha uno attorno lo trova lì.
export const RICHIAMO = 40 * TASSELLO;

// La cenere che resta nella fossa: tre giorni di fuoco.
const CENERE = 3;

// Dove, detto come lo dice una frase: "nelle terre lontane", "nel selvatico".
export const DOVE = { 2: "nelle terre lontane", 3: "nel selvatico" };

function casoVero() {
  const numero = new Uint32Array(1);
  globalThis.crypto.getRandomValues(numero);
  return numero[0] / 4294967296;
}
let caso = casoVero;
export function impostaCaso(funzione = null) { caso = funzione ?? casoVero; }

// { tx, ty, fascia, nato, finisce } — il tassello del fuoco; il giaciglio sta a
// sinistra e la cassa a destra.
let acceso = null;

export function attivo() {
  return acceso ? { ...acceso } : null;
}

// I giorni che restano, contando oggi.
export function giorniRimasti(giorno = tempo.giornoCorrente()) {
  return acceso ? Math.max(0, acceso.finisce - giorno) : 0;
}

// Da che parte sta, detta come la direbbe chi guarda il fumo.
const DIREZIONI = ["est", "nord-est", "nord", "nord-ovest", "ovest", "sud-ovest", "sud", "sud-est"];
export function direzione(dx, dy) {
  const angolo = Math.atan2(-dy, dx);
  const settore = Math.round(angolo / (Math.PI / 4));
  return DIREZIONI[((settore % 8) + 8) % 8];
}

// Un tassello su cui si può accampare: erba, sterpaglia o terra, niente sopra,
// niente di tuo.
function libero(tx, ty) {
  const t = mappa.terrenoDi(tx, ty);
  if (t !== TERRENO.ERBA && t !== TERRENO.STERPAGLIA && t !== TERRENO.TERRA) return false;
  return mappa.oggettoDi(tx, ty) === OGGETTO.NESSUNO && !modifiche.di(tx, ty);
}

// Un posto per il bivacco nella fascia data: tre tasselli in fila e il giro
// attorno liberi, fuori dalle rovine, lontano da chi guarda. null se in
// quaranta tentativi la valle non ne offre uno (acqua, bosco fitto).
function cercaPosto(fascia, eroe) {
  const centro = fasce.centro();
  const da = fasce.FASCE[fascia - 1].fino;
  const a = Number.isFinite(fasce.FASCE[fascia].fino) ? fasce.FASCE[fascia].fino : FINO_AL_SELVATICO;
  const tu = eroe ? { tx: Math.floor(eroe.px / TASSELLO), ty: Math.floor(eroe.py / TASSELLO) } : null;
  for (let prova = 0; prova < 40; prova += 1) {
    const angolo = caso() * Math.PI * 2;
    const distanza = da + caso() * (a - da);
    const tx = Math.round(centro.tx + Math.cos(angolo) * distanza);
    const ty = Math.round(centro.ty + Math.sin(angolo) * distanza);
    if (fasce.diTassello(tx, ty) !== fascia) continue;
    if (tu && Math.hypot(tx - tu.tx, ty - tu.ty) < LONTANO_DA_TE) continue;
    if (mappa.luogoIn(tx, ty, 2)) continue;
    let ok = true;
    for (let dy = -1; dy <= 1 && ok; dy += 1) for (let dx = -2; dx <= 2 && ok; dx += 1) ok = libero(tx + dx, ty + dy);
    if (ok) return { tx, ty, fascia };
  }
  return null;
}

function accendi(posto, giorno) {
  const { tx, ty, fascia } = posto;
  mappa.cambiaTassello(tx - 1, ty, { oggetto: OGGETTO.GIACIGLIO, bivacco: true });
  mappa.cambiaTassello(tx, ty, { oggetto: OGGETTO.FALO_ACCESO, legna: 2, bivacco: true });
  mappa.cambiaTassello(tx + 1, ty, { oggetto: OGGETTO.CASSA, contenuto: contenitori.provvisteDelBivacco(fascia, caso), bivacco: true });
  acceso = { tx, ty, fascia, nato: giorno, finisce: giorno + GIORNI };
}

// Il fuoco si spegne: resta la fossa con la cenere, come un falò qualunque, e
// il resto sparisce — la cassa con quello che c'era ancora dentro. Si toglie
// solo quello che è ancora del bivacco: una cassa smontata o un giaciglio
// raccolto sono già tuoi.
function spegni() {
  const { tx, ty } = acceso;
  if (modifiche.di(tx, ty)?.bivacco) mappa.cambiaTassello(tx, ty, { oggetto: OGGETTO.FALO_SPENTO, cenere: CENERE });
  for (const x of [tx - 1, tx + 1]) {
    // null torna alla generazione, che lì non aveva niente (vedi cercaPosto).
    if (modifiche.di(x, ty)?.bivacco) mappa.cambiaTassello(x, ty, null);
  }
  acceso = null;
}

// A mezzanotte: il fuoco acceso da tre giorni si spegne; se non ce n'è uno
// acceso, se ne accende forse uno nuovo. Mai tutti e due la stessa notte: fra
// un fuoco e l'altro passa almeno un giorno. Restituisce cosa è successo,
// perché il mattino lo deve dire.
export function nuovoGiorno(giorno = tempo.giornoCorrente(), eroe = null) {
  if (acceso) {
    if (giorno < acceso.finisce) return { acceso: null, spento: false };
    spegni();
    return { acceso: null, spento: true };
  }
  if (caso() >= PROBABILITA) return { acceso: null, spento: false };
  const fascia = FASCE_DEL_FUOCO[Math.floor(caso() * FASCE_DEL_FUOCO.length)];
  const posto = cercaPosto(fascia, eroe);
  if (!posto) return { acceso: null, spento: false };
  accendi(posto, giorno);
  // Da che parte, vista da chi legge la notizia: da dove sei, o dalla
  // fattoria se non si sa.
  const da = eroe ? { tx: eroe.px / TASSELLO, ty: eroe.py / TASSELLO } : fasce.centro();
  return { acceso: { ...attivo(), direzione: direzione(posto.tx - da.tx, posto.ty - da.ty), dove: DOVE[posto.fascia] }, spento: false };
}

// Di notte il fuoco chiama chi ha attorno, come la campana (vedi infetti.js).
export function richiamo(e) {
  if (!acceso || !tempo.eNotte()) return null;
  const x = (acceso.tx + 0.5) * TASSELLO;
  const y = (acceso.ty + 0.75) * TASSELLO;
  return Math.hypot(e.px - x, e.py - y) <= RICHIAMO ? { x, y } : null;
}

export function stato() {
  return acceso ? { ...acceso } : null;
}

export function statoValido(s) {
  if (s === null) return true;
  return typeof s === "object" && Number.isInteger(s.tx) && Number.isInteger(s.ty)
    && FASCE_DEL_FUOCO.includes(s.fascia) && Number.isInteger(s.nato) && s.nato >= 1
    && Number.isInteger(s.finisce) && s.finisce > s.nato && s.finisce - s.nato <= GIORNI;
}

export function ripristina(s) {
  acceso = statoValido(s) && s ? { tx: s.tx, ty: s.ty, fascia: s.fascia, nato: s.nato, finisce: s.finisce } : null;
}

export function reimposta() {
  acceso = null;
}
