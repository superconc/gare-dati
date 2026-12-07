// Indirizzi web comuni a più lettori: piattaforme d'iscrizione, pulizia degli indirizzi, tipo degli allegati.
// (Spostati dal lettore FIDAL il 7/12/2026, quando sono serviti anche a Wedosport.)

// Piattaforme d'iscrizione note (dominio) e parole tipiche negli indirizzi delle pagine d'iscrizione.
const PIATTAFORME = {
  'endu.net': 'Endu', 'wedosport.net': 'WeDoSport', 'icron.it': 'ICRON', 'mysdam.net': 'SDAM', 'mysdam.it': 'SDAM',
  'tds-live.com': 'TDS', 'otc-srl.it': 'OTC', 'kronoservice.com': 'Kronoservice', 'enternow.it': 'EnterNow',
  'irunning.it': 'iRunning', 'racetime.it': 'Racetime', 'sportrace.it': 'SportRace', 'speedpass.it': 'Speedpass',
  'raceresult.com': 'RaceResult', 'njuko.net': 'Njuko', 'ticketsport.it': 'TicketSport', 'eventbrite.it': 'Eventbrite',
  'eventbrite.com': 'Eventbrite', 'amicacci.it': 'Amicacci', 'cronogare.it': 'Cronogare',
};
const PAROLE_ISCRIZIONE = /iscri[zv]|registr|subscri|entry|entries|sign-?up|ticket/i;

/** Piattaforma d'iscrizione dell'indirizzo (nome) oppure null. */
export function piattaforma(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; }
  const voce = Object.entries(PIATTAFORME).find(([d]) => host === d || host.endsWith(`.${d}`));
  if (voce) return voce[1];
  return PAROLE_ISCRIZIONE.test(url) ? 'pagina d\'iscrizione' : null;
}

/** Indirizzo scritto a mano → URL valido (aggiunge http:// a «www.…», codifica gli spazi) oppure null. */
export const pulisciUrl = (u) => {
  const t = u.trim().replace(/\s/g, '%20');
  const conSchema = /^https?:\/\//i.test(t) ? t : /^www\./i.test(t) ? `http://${t}` : null;
  if (!conSchema) return null;
  try { const x = new URL(conSchema); x.hostname = x.hostname.toLowerCase(); return x.toString(); } catch { return null; }
};

/** «… regolamento2.pdf» → Regolamento; «… volantino2.pdf» → Volantino; altrimenti Allegato. */
export function tipoAllegato(url) {
  const n = decodeURIComponent(url.split('/').pop() ?? '').toLowerCase();
  if (/regolament/.test(n)) return 'Regolamento';
  if (/volantin|locandin|flyer|brochure/.test(n)) return 'Volantino';
  if (/percors|mappa|altimetri/.test(n)) return 'Percorso';
  return 'Allegato';
}
