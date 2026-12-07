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

// Paesi (campo «nazione», decisione del 7/12/2026: gare all'estero online con la dicitura «Estero»).
// Sigla ISO 3166 a due lettere → nome italiano. «IT» = Italia (valore predefinito); «ZZ» = estero, paese non indicato
// dalla fonte (FIDAL scrive solo «Belgrado --»): il paese si sceglie poi a mano in /admin/.
// Stesso elenco in src/lib/catalogo.ts del sito (PAESI): tenerli allineati.
export const ESTERO_SENZA_PAESE = 'ZZ';
export const PAESI = {
  AD: 'Andorra', AL: 'Albania', AR: 'Argentina', AT: 'Austria', AU: 'Australia', BA: 'Bosnia ed Erzegovina',
  BE: 'Belgio', BG: 'Bulgaria', BR: 'Brasile', CA: 'Canada', CH: 'Svizzera', CL: 'Cile', CN: 'Cina', CY: 'Cipro',
  CZ: 'Repubblica Ceca', DE: 'Germania', DK: 'Danimarca', EE: 'Estonia', ES: 'Spagna', FI: 'Finlandia', FR: 'Francia',
  GB: 'Regno Unito', GR: 'Grecia', HR: 'Croazia', HU: 'Ungheria', IE: 'Irlanda', IS: 'Islanda', IT: 'Italia',
  JP: 'Giappone', KE: 'Kenya', LI: 'Liechtenstein', LT: 'Lituania', LU: 'Lussemburgo', LV: 'Lettonia', MA: 'Marocco',
  MC: 'Principato di Monaco', ME: 'Montenegro', MK: 'Macedonia del Nord', MT: 'Malta', MX: 'Messico', NL: 'Paesi Bassi',
  NO: 'Norvegia', NP: 'Nepal', NZ: 'Nuova Zelanda', PL: 'Polonia', PT: 'Portogallo', RO: 'Romania', RS: 'Serbia',
  SE: 'Svezia', SI: 'Slovenia', SK: 'Slovacchia', SM: 'San Marino', TR: 'Turchia', UA: 'Ucraina', US: 'Stati Uniti',
  VA: 'Città del Vaticano', ZA: 'Sudafrica',
};
// Altri nomi con cui le fonti scrivono i paesi (italiano e inglese), oltre a quelli dell'elenco.
const ALTRI_NOMI = {
  usa: 'US', statiunitidamerica: 'US', unitedstates: 'US', inghilterra: 'GB', scozia: 'GB', galles: 'GB', uk: 'GB',
  unitedkingdom: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', olanda: 'NL', netherlands: 'NL', cechia: 'CZ',
  czechia: 'CZ', czechrepublic: 'CZ', monaco: 'MC', vaticano: 'VA', macedonia: 'MK', switzerland: 'CH', suisse: 'CH',
  schweiz: 'CH', france: 'FR', spain: 'ES', espana: 'ES', germany: 'DE', deutschland: 'DE', osterreich: 'AT',
  croatia: 'HR', slovenija: 'SI', greece: 'GR', portugal: 'PT', norway: 'NO', poland: 'PL', italy: 'IT',
};
const SIGLA_PAESE = {
  ...Object.fromEntries(Object.entries(PAESI).map(([sigla, nome]) => [chiaveComune(nome), sigla])),
  ...ALTRI_NOMI,
};

/** «Spagna» → ES; «Regno Unito» → GB; «Switzerland» → CH; nome sconosciuto → null. */
export const siglaPaese = (nome) => SIGLA_PAESE[chiaveComune(nome)] ?? null;

/** Valore di una fonte («IT», «ch», «Spagna», «Italy») → sigla a due lettere, o null se non si riconosce. */
export function codicePaese(v) {
  const t = String(v ?? '').trim();
  if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
  return t ? siglaPaese(t) : null;
}
