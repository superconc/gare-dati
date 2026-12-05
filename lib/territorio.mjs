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
