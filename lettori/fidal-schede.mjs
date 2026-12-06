// Scheda della singola gara su fidal.it (https://www.fidal.it/calendario/<nome>/<codice>), decisione del 6/12/2026.
// Righe «etichetta → valore» (<td><b>Etichetta</b></td><td>valore</td>). Si prendono SOLO:
//   - distanze: riga in corsivo sotto il titolo (gare nazionali, «21.0975km»), altrimenti dal nome;
//   - Organizzatore: nome della società;
//   - Sito web: se è una piattaforma d'iscrizione va in iscrizioni_link, altrimenti è il sito della gara;
//   - Informazioni e Allegati: volantino e regolamento in PDF (calendario.fidal.it/files/…).
// NON si prendono Email, Altre info, Organizzazione/Responsabile: contengono nomi, telefoni ed email di persone.
import { distanze, kmDalNome } from './fidal.mjs';
import { testo } from '../lib/testo.mjs';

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

const pulisciUrl = (u) => {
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

/** HTML della scheda → { km, organizzatore, sito_ufficiale, iscrizioni_link, allegati } (campi assenti = null/[]). */
export function leggiScheda(html, nome = '') {
  const i = html.indexOf('<h1');
  const j = html.indexOf('Condividi con', i);
  if (i < 0) return null;
  const blocco = html.slice(i, j > i ? j : undefined);
  const campi = {};
  for (const [, etichetta, valore] of blocco.matchAll(/<td>\s*<b>([^<]+)<\/b>\s*<\/td>\s*<td[^>]*>(.*?)<\/td>/gs)) {
    campi[testo(etichetta).toLowerCase()] = valore;
  }
  // riga in corsivo sotto il titolo: distanze (nazionali) oppure circuito
  const corsivo = (blocco.match(/<\/h1>\s*<label[^>]*italic[^>]*>(.*?)<\/label>/s) ?? [])[1];
  const km = (distanze(testo(corsivo ?? ''))?.map((d) => d.km)) ?? kmDalNome(nome);

  const sitoGrezzo = campi['sito web'] ? (campi['sito web'].match(/href="([^"]+)"/) ?? [])[1] ?? testo(campi['sito web']) : null;
  const sito = sitoGrezzo ? pulisciUrl(sitoGrezzo) : null;
  const iscr = sito && piattaforma(sito) ? sito : null;

  const allegati = [];
  for (const k of ['informazioni', 'allegati']) {
    for (const [, href] of (campi[k] ?? '').matchAll(/href="([^"]+)"/g)) {
      const link = pulisciUrl(href);
      if (link && !allegati.some((a) => a.link === link)) allegati.push({ tipo: tipoAllegato(link), link });
    }
  }
  return {
    km,
    organizzatore: campi.organizzatore ? testo(campi.organizzatore) || null : null,
    sito_ufficiale: iscr ? null : sito,
    iscrizioni_link: iscr,
    iscrizioni_piattaforma: iscr ? piattaforma(iscr) : null,
    allegati,
  };
}

const NOMI_DISTANZE = { 42.195: 'Maratona', 21.098: 'Mezza maratona', 21.097: 'Mezza maratona' };

/**
 * Apre la scheda di ogni gara non ancora passata e completa: percorsi (solo se mancano), organizzatore, sito, pagina
 * d'iscrizione, allegati. Un errore su una scheda non ferma il giro: finisce nel rapporto.
 */
export async function completaConSchede(gare, { oggi = new Date(), log = () => {}, scarica } = {}) {
  const oggiIso = oggi.toISOString().slice(0, 10);
  const daLeggere = gare.filter((g) => g.link && g.data && g.data >= oggiIso);
  const rapporto = { schede: daLeggere.length, schede_lette: 0, schede_errori: [], con_km: 0, con_sito: 0, con_iscrizioni: 0, con_allegati: 0 };
  for (const [i, g] of daLeggere.entries()) {
    try {
      const s = leggiScheda(await scarica(g.link), g.nome);
      if (!s) throw new Error(`${g.link}: scheda senza titolo`);
      rapporto.schede_lette++;
      const presi = [];
      if (!g.percorsi?.length && s.km.length) {
        g.percorsi = s.km.map((km) => ({ km, nome: NOMI_DISTANZE[km] ?? null }));
        presi.push('distanze');
        rapporto.con_km++;
      }
      if (s.organizzatore) { g.organizzatore = s.organizzatore; presi.push('organizzatore'); }
      if (s.sito_ufficiale) { g.sito_ufficiale = s.sito_ufficiale; presi.push('sito'); rapporto.con_sito++; }
      if (s.iscrizioni_link) {
        g.iscrizioni_link = s.iscrizioni_link;
        g.iscrizioni_piattaforma = s.iscrizioni_piattaforma;
        presi.push('pagina d\'iscrizione');
        rapporto.con_iscrizioni++;
      }
      if (s.allegati.length) { g.allegati = s.allegati; presi.push('allegati'); rapporto.con_allegati++; }
      if (presi.length) g.dati = `${g.dati}; dalla scheda FIDAL: ${presi.join(', ')}`;
    } catch (e) {
      rapporto.schede_errori.push(e.message);
    }
    if ((i + 1) % 50 === 0) log(`${i + 1}/${daLeggere.length} schede`);
  }
  return rapporto;
}
