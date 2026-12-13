// A cosa serve (M7.18.69): una riga per ogni cosa dello zaino.
//
// Il gioco diceva i tasti — "E MANGIA", "C COSTRUIRE" — ma non a cosa
// servisse quello che si aveva in mano. Un sacco di farina trovato al mulino
// restava un sacco di farina: niente diceva che al fuoco diventa pane, e
// l'unico modo di scoprirlo era chiederlo fuori dal gioco. Una regola che non
// si trova è come se non ci fosse — lo diceva già il promemoria dei comandi,
// e vale anche per le cose.
//
// Le righe sono scritte a mano e non ricavate dal catalogo: "cuoce: pane"
// direbbe come, non perché, e la ragione è la cosa che serve sapere. Sono
// corte perché si leggono in un secondo, sopra lo zaino, mentre si cammina:
// dicono il primo uso, non il manuale. Un collaudo controlla che ogni cosa
// del catalogo ne abbia una e che ognuna stia nel riquadro delle ricette.
//
// Si mostrano quando si sceglie una casella (sopra lo zaino, per qualche
// secondo), sotto la cassa per la casella su cui sta il cursore, e in fondo
// alle ricette per quella scelta.
export const USI = {
  // Da mangiare. Quanto dura è la cosa che decide se portarlo in viaggio.
  carne_cruda: "cuocila al fuoco o seccala all'essiccatoio",
  carne_arrostita: "nutre bene; dura quattro giorni",
  carne_secca: "dura dodici giorni: scorta da viaggio",
  pesce_crudo: "cuocilo al fuoco o seccalo all'essiccatoio",
  pesce_arrostito: "nutre bene; dura quattro giorni",
  pesce_secco: "dura dodici giorni: scorta da viaggio",
  bacche: "si mangiano; al fuoco si seccano",
  bacche_secche: "durano dieci giorni",
  rapa: "si mangia; arrostita sfama del tutto",
  rapa_arrostita: "sfama del tutto, ma dura due giorni",
  patata: "si pianta o si arrostisce; dura due settimane",
  patata_arrostita: "nutre bene; dura due giorni",
  fagioli: "si seminano, si cuociono o si seccano",
  fagioli_cotti: "nutrono; durano due giorni",
  fagioli_secchi: "durano sedici giorni: scorta d'inverno",
  cavolo: "si mangia; con rapa o patata fa la zuppa",
  zuppa: "sfama e disseta; dura due giorni",
  farina: "cuocila al fuoco: diventa pane",
  pane: "nutre bene e dura otto giorni",
  uovo: "si mangia; cotto nutre di più",
  uovo_cotto: "nutre; dura due giorni",
  conserva: "sfama del tutto e dura sedici giorni",
  secchio_pieno: "bevi con E, o innaffia una pianta",

  // L'orto e i polli.
  semi: "semi di rapa: seminali sulla terra zappata",
  semi_cavolo: "il cavolo regge l'inverno: seminalo",
  semi_lino: "il lino dà il filo: seminalo nell'orto",
  grano: "si semina; al mulino diventa farina",
  grano_antico: "seminalo: regge la sete, rende grano e semi",
  cenere: "spargila sull'orto: ingrassa, via i parassiti",
  pollina: "spargila sull'orto: ingrassa la terra",
  spaventapasseri: "posalo nell'orto: tiene via le bestie",
  zappa: "zappa la terra; raccoglie la pollina",
  secchio: "riempilo all'acqua: si beve e si innaffia",
  annaffiatoio: "riempilo all'acqua: innaffia tre piante",
  annaffiatoio_pieno: "innaffia tre piante alla volta",
  pollo: "posalo nel recinto: diventa tuo e fa uova",
  gallo: "nel recinto con le galline nascono pulcini",

  // I materiali.
  legna: "brucia nei fuochi; serve a costruire",
  ramo: "per attrezzi e torce; brucia",
  pietra: "attrezzi, muri e focolare; ripara",
  fibra: "torce e giacigli; ripara gli attrezzi",
  filo: "bende, canna, pelli; vale come fibra",
  pelle: "al banco: pelliccia o giaciglio di pelli",
  rottami: "al banco, col fuoco acceso: attrezzi di ferro",

  // Gli attrezzi e quello che si porta addosso.
  ascia: "abbatte un albero in due colpi; è un'arma",
  piccone: "spacca sassi, muri e la parete della cava",
  lancia: "arriva lontano: colpisci prima tu",
  // Il ferro (M7.18.72): quello che fa meglio, e che dura il doppio.
  ascia_ferro: "un albero in un colpo; dura il doppio",
  piccone_ferro: "un muro in un colpo; dura il doppio",
  zappa_ferro: "zappa la terra; dura il doppio",
  lancia_ferro: "un infetto in due colpi; dura il doppio",
  canna: "davanti all'acqua, spazio per pescare",
  torcia: "fa luce in mano o piantata; non scalda",
  benda: "E per fasciarti: cura e toglie l'infezione",
  pelliccia: "indossala con E: il gelo morde meno",

  // La casa.
  banco: "vicino al banco si fanno più ricette",
  falo: "posalo e caricalo: scalda e cuoce",
  focolare: "in casa: scalda la stanza e cuoce",
  essiccatoio: "secca carne, pesce e fagioli",
  cassa: "dodici caselle; il cibo dura il triplo",
  giaciglio: "posalo e dormici sopra",
  giaciglio_pelli: "d'inverno si riposa meglio",
  letto: "sul pavimento: si guarisce tre volte prima",
  pavimento: "al chiuso: tiene il calore, regge il letto",
  muro: "chiude le stanze a freddo e infetti",
  porta: "chiusa fa da muro, aperta si passa",
  steccato: "il recinto dei polli",
  cancello: "la porta del recinto: chiudila la sera",
  pollaio: "nel recinto: mangiatoia e riparo dei polli",
};

// La riga di una cosa, o null se non ne ha (le cose senza nome non arrivano
// nello zaino).
export function usoDi(cosa) {
  return (cosa && USI[cosa]) ?? null;
}
