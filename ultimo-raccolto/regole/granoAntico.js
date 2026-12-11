// Il grano antico (M7.18.70): l'obiettivo del gioco.
//
// Fino a qui la partita non aveva una fine e non chiedeva niente oltre a
// restare vivi. Adesso c'è una cosa da fare: ritrovare il grano antico e farlo
// ripartire. Si sa dall'inizio che esiste e dove l'avevano messo — i mugnai
// del selvatico — e nient'altro: quali mulini, e dove, li si cerca da soli, con
// la torre e con la mappa. È la ragione per fare il viaggio lungo, quello di
// una notte almeno fuori casa, nella fascia dove escono già al tramonto.
//
// Quello che sa fare il grano antico è scritto in colture.js: regge la sete.
// Qui c'è solo la storia: se è già stata raccontata, e se — e quando — il
// grano è tornato. Tutte e due vanno nel salvataggio: una partita caricata
// non deve sentirsi raccontare di nuovo la leggenda, e la schermata del
// ritorno si vede una volta sola.
import * as fasce from "./fasce.js";

// Quanti semi stanno nella cassa di un mulino del selvatico. Tre: abbastanza
// per un primo campo, pochi per sprecarli.
export const SEMI_NEL_MULINO = 3;

// Da che fascia di distanza i mulini lo custodiscono: il selvatico (vedi
// fasce.js), cioè oltre i settecentocinquanta tasselli dalla fattoria.
export const FASCIA = 3;

// La leggenda, come la dice il diario la prima volta: una riga che sta nel
// pannello del diario senza accorciarsi, perché la seconda metà — dove — è
// quella che serve. E come la dice l'annuncio, su due righe sotto il titolo:
// su una sola passerebbe sotto le scritte del tempo, in alto a destra.
export const RACCONTO = "il grano antico non teme la sete: sta nei mulini del selvatico";
export const ANNUNCIO = {
  testo: "si racconta del grano antico",
  sotto: "non temeva la sete:\nlo tenevano i mulini del selvatico",
};

let raccontato = false;
let tornato = null;

// Questa cassa custodisce il grano antico? Quella di un mulino nel selvatico.
export function custodito(luogo, tx, ty) {
  return luogo?.unico === "mulino" && fasce.diTassello(tx, ty) >= FASCIA;
}

export function daRaccontare() {
  return !raccontato;
}

export function racconta() {
  raccontato = true;
}

export function eTornato() {
  return tornato !== null;
}

export function giornoDelRitorno() {
  return tornato;
}

// Una spiga matura di grano antico raccolta: vero la prima volta, quando il
// grano torna nella valle, e mai più dopo.
export function raccolto(giorno) {
  if (tornato !== null) return false;
  tornato = giorno;
  return true;
}

export function stato() {
  return { raccontato, tornato };
}

export function statoValido(s) {
  return s !== null && typeof s === "object" && typeof s.raccontato === "boolean"
    && (s.tornato === null || (Number.isInteger(s.tornato) && s.tornato >= 1));
}

// Un salvataggio di prima di M7.18.70 non ce l'ha: la leggenda non gli è mai
// stata raccontata, e la si racconta caricandolo.
export function ripristina(s) {
  raccontato = s?.raccontato === true;
  tornato = Number.isInteger(s?.tornato) && s.tornato >= 1 ? s.tornato : null;
}

export function reimposta() {
  raccontato = false;
  tornato = null;
}
