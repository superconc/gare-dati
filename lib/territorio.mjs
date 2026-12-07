// Province italiane (sigla → regione) e regioni come le chiama il calendario FIDAL.

export const REGIONI_FIDAL = {
  ABRUZZO: 'Abruzzo',
  ALTOADIGE: 'Trentino-Alto Adige',
  BASILICATA: 'Basilicata',
  CALABRIA: 'Calabria',
  CAMPANIA: 'Campania',
  EMILIAROMAGNA: 'Emilia-Romagna',
  FRIULIVENEZIAGIULIA: 'Friuli-Venezia Giulia',
  LAZIO: 'Lazio',
  LIGURIA: 'Liguria',
  LOMBARDIA: 'Lombardia',
  MARCHE: 'Marche',
  MOLISE: 'Molise',
  PIEMONTE: 'Piemonte',
  PUGLIA: 'Puglia',
  SARDEGNA: 'Sardegna',
  SICILIA: 'Sicilia',
  TOSCANA: 'Toscana',
  TRENTINO: 'Trentino-Alto Adige',
  UMBRIA: 'Umbria',
  VALLEDAOSTA: "Valle d'Aosta",
  VENETO: 'Veneto',
};

const PROVINCE = {
  Abruzzo: 'AQ CH PE TE',
  Basilicata: 'MT PZ',
  Calabria: 'CS CZ KR RC VV',
  Campania: 'AV BN CE NA SA',
  'Emilia-Romagna': 'BO FC FE MO PC PR RA RE RN',
  'Friuli-Venezia Giulia': 'GO PN TS UD',
  Lazio: 'FR LT RI RM VT',
  Liguria: 'GE IM SP SV',
  Lombardia: 'BG BS CO CR LC LO MB MI MN PV SO VA',
  Marche: 'AN AP FM MC PU',
  Molise: 'CB IS',
  Piemonte: 'AL AT BI CN NO TO VB VC',
  Puglia: 'BA BR BT FG LE TA',
  Sardegna: 'CA NU OR SS SU OT OG CI VS', // con le vecchie sigle (Olbia-Tempio, Ogliastra, Carbonia-Iglesias, Medio Campidano), ancora usate da FIDAL
  Sicilia: 'AG CL CT EN ME PA RG SR TP',
  Toscana: 'AR FI GR LI LU MS PI PO PT SI',
  'Trentino-Alto Adige': 'BZ TN',
  Umbria: 'PG TR',
  "Valle d'Aosta": 'AO',
  Veneto: 'BL PD RO TV VE VI VR',
};

/** Sigla della provincia → regione (es. BG → Lombardia). */
export const REGIONE_DI = Object.fromEntries(
  Object.entries(PROVINCE).flatMap(([regione, sigle]) => sigle.split(' ').map((s) => [s, regione])),
);

// Capoluoghi di provincia (nome → sigla), per le fonti che scrivono «Trento» senza «(TN)».
const CAPOLUOGHI = {
  AG: 'Agrigento', AL: 'Alessandria', AN: 'Ancona', AO: 'Aosta', AP: 'Ascoli Piceno', AQ: "L'Aquila", AR: 'Arezzo',
  AT: 'Asti', AV: 'Avellino', BA: 'Bari', BG: 'Bergamo', BI: 'Biella', BL: 'Belluno', BN: 'Benevento', BO: 'Bologna',
  BR: 'Brindisi', BS: 'Brescia', BT: 'Barletta|Andria|Trani', BZ: 'Bolzano', CA: 'Cagliari', CB: 'Campobasso',
  CE: 'Caserta', CH: 'Chieti', CL: 'Caltanissetta', CN: 'Cuneo', CO: 'Como', CR: 'Cremona', CS: 'Cosenza',
  CT: 'Catania', CZ: 'Catanzaro', EN: 'Enna', FC: 'Forlì|Cesena', FE: 'Ferrara', FG: 'Foggia', FI: 'Firenze',
  FM: 'Fermo', FR: 'Frosinone', GE: 'Genova', GO: 'Gorizia', GR: 'Grosseto', IM: 'Imperia', IS: 'Isernia',
  KR: 'Crotone', LC: 'Lecco', LE: 'Lecce', LI: 'Livorno', LO: 'Lodi', LT: 'Latina', LU: 'Lucca', MB: 'Monza',
  MC: 'Macerata', ME: 'Messina', MI: 'Milano', MN: 'Mantova', MO: 'Modena', MS: 'Massa|Carrara', MT: 'Matera',
  NA: 'Napoli', NO: 'Novara', NU: 'Nuoro', OR: 'Oristano', PA: 'Palermo', PC: 'Piacenza', PD: 'Padova', PE: 'Pescara',
  PG: 'Perugia', PI: 'Pisa', PN: 'Pordenone', PO: 'Prato', PR: 'Parma', PT: 'Pistoia', PU: 'Pesaro|Urbino',
  PV: 'Pavia', PZ: 'Potenza', RA: 'Ravenna', RC: 'Reggio Calabria|Reggio di Calabria', RE: "Reggio Emilia|Reggio nell'Emilia",
  RG: 'Ragusa', RI: 'Rieti', RM: 'Roma', RN: 'Rimini', RO: 'Rovigo', SA: 'Salerno', SI: 'Siena', SO: 'Sondrio',
  SP: 'La Spezia', SR: 'Siracusa', SS: 'Sassari', SU: 'Carbonia', SV: 'Savona', TA: 'Taranto', TE: 'Teramo',
  TN: 'Trento', TO: 'Torino', TP: 'Trapani', TR: 'Terni', TS: 'Trieste', TV: 'Treviso', UD: 'Udine', VA: 'Varese',
  VB: 'Verbania', VC: 'Vercelli', VE: 'Venezia', VI: 'Vicenza', VR: 'Verona', VT: 'Viterbo', VV: 'Vibo Valentia',
};
const chiaveComune = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const SIGLA_CAPOLUOGO = Object.fromEntries(
  Object.entries(CAPOLUOGHI).flatMap(([sigla, nomi]) => nomi.split('|').map((n) => [chiaveComune(n), sigla])),
);

/** «Trento» → TN; «Forlì» → FC; un comune che non è capoluogo → null. */
export const siglaCapoluogo = (comune) => SIGLA_CAPOLUOGO[chiaveComune(comune)] ?? null;
