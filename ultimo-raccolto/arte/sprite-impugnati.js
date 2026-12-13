// Gli oggetti come si vedono in mano al superstite.
//
// Non sono le icone dello zaino rimpicciolite: un'icona è fatta per leggersi
// isolata dentro una casella, un oggetto impugnato per leggersi addosso a una
// figura alta ventiquattro pixel, dove ha a disposizione cinque o sei pixel in
// larghezza. Perciò sono disegni a parte, stretti e allungati: un manico che
// sporge oltre la sagoma si riconosce anche quando la testa dell'attrezzo è
// minuscola.
//
// Sono disegnati per la mano sinistra di chi guarda. La direzione destra si
// ottiene riflettendo l'intera figura già composta (vedi giocatore.js), quindi
// qui non serve una seconda versione.

export const TORCIA = [
  ".v.",
  "vuv",
  "vuv",
  ".u.",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
];

export const ASCIA = [
  ".eee.",
  "efffe",
  ".eehg",
  "...hg",
  "...hg",
  "...hg",
  "...hg",
  "...hg",
  "...hg",
];

// La lancia è più lunga di tutto il resto, e deve esserlo: è l'unica cosa che
// si tiene in mano il cui senso è la distanza. Un'asta di tre pixel per tredici
// sporge sopra la testa e sotto il pugno, e si riconosce da lontano per quello
// che è — qualcosa che arriva prima di te.
export const LANCIA = [
  ".s.",
  "sss",
  ".s.",
  ".h.",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  ".g.",
];

// Il piccone (M7.18.56), come l'ascia: la testa in alto, il manico nel pugno.
export const PICCONE = [
  "effff",
  "f.hge",
  "..hg.",
  "..hg.",
  "..hg.",
  "..hg.",
  "..hg.",
  "..hg.",
  "..gg.",
];

export const ZAPPA = [
  "eee..",
  "eee..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
];

// Il ferro (M7.18.72): le stesse sagome, il ferro azzurro e il filo lucido.
// In mano conta che si veda da lontano che non è più pietra.
export const ASCIA_FERRO = [
  ".ooo.",
  "Bssso",
  ".oohg",
  "...hg",
  "...hg",
  "...hg",
  "...hg",
  "...hg",
  "...hg",
];

export const LANCIA_FERRO = [
  ".B.",
  "sBs",
  "sss",
  ".o.",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  "ghg",
  ".g.",
];

export const PICCONE_FERRO = [
  "ossso",
  "B.hgB",
  "..hg.",
  "..hg.",
  "..hg.",
  "..hg.",
  "..hg.",
  "..hg.",
  "..gg.",
];

export const ZAPPA_FERRO = [
  "Bss..",
  "Bso..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
  ".hg..",
];


export const CANNA = [
 "...hB","..h.B",".h..B",".h..B",".h..B",".h..B",
 ".h..B",".h..B",".h..v",".h...",".h...",".g...",
];
