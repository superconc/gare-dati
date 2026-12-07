// Lettore del calendario FIDAL (https://www.fidal.it/calendario.php).
// Decisioni del 5/12/2026 (docs/calendario-gare.md del sito, «Decisioni sul lettore FIDAL»):
//   - calendario nazionale (livello COD, con le internazionali) + regionale (livello REG) di tutte le regioni, 12 mesi avanti;
//     dal 7/12/2026 il regionale si legge con UNA pagina al mese (new_regione vuoto = tutte le regioni insieme) invece di
//     21: stesse gare (verificato su marzo e dicembre 2027), provincia in ogni riga, regione ricavata dalla provincia;
//   - scheda di ogni gara futura, ma non tutte ogni settimana: vedi parti/fidal-schede.mjs («Quali schede leggere»);
//   - tipologie tenute: strada, ultramaratona (→ strada), montagna e trail (→ trail), cross (→ cross), tipologia vuota
//     (→ senza disciplina, da classificare in /admin/); scartate pista, indoor, outdoor, marcia, nordic walking.
import { definisciLettore } from '../lib/lettore.mjs';
import { completaConSchede } from './parti/fidal-schede.mjs';
import { ESTERO_SENZA_PAESE, REGIONE_DI, REGIONI_FIDAL } from '../lib/territorio.mjs';
import { nomeLeggibile, slug, testo } from '../lib/testo.mjs';

export const FONTE = 'FIDAL';
export const FONTE_NOME = 'FIDAL – calendario nazionale'; // nome della fonte nella tabella dev_fonti

const BASE = 'https://www.fidal.it/calendario.php';

/** Tipologia FIDAL → disciplina del catalogo; null = tenuta senza disciplina; assente = scartata. */
export const DISCIPLINA_DI = {
  STRADA: 'strada',
  ULTRAMARATONA: 'strada',
  MONTAGNA: 'trail',
  TRAIL: 'trail',
  'MONTAGNA/TRAIL': 'trail',
  'ULTRAMARATONA/TRAIL': 'trail',
  CROSS: 'cross',
  '': null,
};
export const SCARTATE = new Set(['PISTA', 'INDOOR', 'OUTDOOR', 'MARCIA SU STRADA', 'MARCIA', 'NORDIC WALKING']);

export const urlCalendario = ({ livello, regione = '', anno, mese }) =>
  `${BASE}?submit=Invia&livello=${livello}&new_regione=${regione}&anno=${anno}&mese=${mese}`;

/** Estrae le righe della tabella del calendario da una pagina. */
export function leggiPagina(html, { anno, mese, regione }) {
  const inizio = html.indexOf('<div class="table_btm">');
  if (inizio < 0) return { righe: [], tabella: false };
  const tabella = html.slice(inizio, html.indexOf('</table>', inizio));
  const righe = [];
  for (const [, tr] of tabella.matchAll(/<tr>(.*?)<\/tr>/gs)) {
    const td = [...tr.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => m[1]);
    if (td.length < 6) continue;
    const [gg, mm] = testo(td[1]).split('/').map(Number);
    const a = td[3].match(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/s);
    if (!a || !gg || !mm) continue;
    const link = a[1].trim().replace(/^http:/, 'https:').replace(/\s/g, '%20'); // la FIDAL a volte lascia spazi nell'indirizzo
    const codice = link.split('/').pop();
    const circuito = testo((td[3].match(/<font[^>]*>(.*?)<\/font>/s) ?? [])[1]);
    const livello = (td[2].match(/title="([^"]+)"/) ?? [])[1] ?? testo(td[2]);
    const grezza = testo(td[5]);
    // «Belgrado --»: località senza provincia (estero, oppure «Sdd --» / «Sedi Varie --» = sede da definire)
    const senzaProvincia = /-{2,}\s*$/.test(grezza);
    const localita = grezza.replace(/\s*-{2,}\s*$/, '');
    const rsm = localita.match(/^(.*?\S)(?:\s+RSM|\s*\(RSM\))$/); // «San Marino RSM», «Falciano RSM»: Repubblica di San Marino
    // «Gussago (BS)» oppure, a volte, «Roma RM»
    const lp = rsm ? null : localita.match(/^(.*?)\s*\(([A-Z]{2})\)\s*$/) ?? localita.match(/^(.*?\S)\s+([A-Z]{2})$/);
    righe.push({
      codice,
      link,
      nomeFidal: testo(a[2]),
      // l'anno è quello della pagina; una data di gennaio su una pagina di dicembre appartiene all'anno dopo
      data: `${mm < mese ? anno + 1 : anno}-${String(mm).padStart(2, '0')}-${String(gg).padStart(2, '0')}`,
      livello: testo(livello),
      tipologia: testo(td[4]).toUpperCase(),
      comune: rsm ? rsm[1] : lp ? lp[1] : localita || null,
      provincia: lp ? lp[2] : null,
      senzaProvincia,
      sanMarino: Boolean(rsm),
      regioneFidal: regione || null,
      circuito: circuito || null,
    });
  }
  return { righe, tabella: true };
}

// Nel calendario nazionale la riga in corsivo sotto il nome contiene le distanze («10km», «10.5km - 21.0975km»);
// nel regionale di solito il circuito.
const SOLO_DISTANZE = /^\s*\d+(?:[.,]\d+)?\s*km(?:\s*[-–\/]\s*\d+(?:[.,]\d+)?\s*km)*\s*$/i;
const NOMI_DISTANZE = { 42.195: 'Maratona', 21.0975: 'Mezza maratona', 21.097: 'Mezza maratona', 21.1: 'Mezza maratona' };

/** «10.5km - 21.0975km» → [{ km: 10.5 }, { km: 21.0975, nome: 'Mezza maratona' }]; null se non sono distanze. */
export function distanze(t) {
  if (!t || !SOLO_DISTANZE.test(t)) return null;
  return [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*km/gi)]
    .map((m) => Number(m[1].replace(',', '.')))
    .filter((km, i, tutte) => km > 0 && km < 1000 && tutte.indexOf(km) === i)
    .map((km) => ({ km: Math.round(km * 1000) / 1000, nome: NOMI_DISTANZE[km] ?? null }));
}

// Distanze scritte nel nome (decisione del 6/12/2026, per completare le bozze senza km):
// «Km 9,900», «Km. 14/7», «15/22/45 KM», «16k», «Mezza Maratona», «Half Marathon», «Maratona».
// Solo numeri seguiti o preceduti da «km» (o «k» attaccato): «6 – 8 Ore» non è una distanza.
const NUM = String.raw`\d{1,3}(?:[.,]\d{1,3})?`;
const ELENCO = String.raw`${NUM}(?:\s*\/\s*${NUM})*`; // «14/7»: solo la barra separa le distanze («Under 20 - 10Km» non è 20 km)
const numeri = (t) => t.split(/\s*\/\s*/).map((x) => Number(x.replace(',', '.')));
/** «Ecomaratona Di Perugia 15/22/45 KM» → [15, 22, 45]; [] se il nome non contiene distanze. */
export function kmDalNome(nome) {
  const t = (nome ?? '').toLowerCase();
  const km = new Set();
  for (const m of t.matchAll(new RegExp(String.raw`(?<![\d.,])(${ELENCO})\s*(?:km\b|k\b)`, 'g'))) numeri(m[1]).forEach((n) => km.add(n));
  for (const m of t.matchAll(new RegExp(String.raw`\bkm\.?\s*(${ELENCO})(?![\d.,\s\/–-]*(?:ore|h)\b)`, 'g'))) numeri(m[1]).forEach((n) => km.add(n));
  if (/\b(mezza\s*maratona|half\s*marath?on)\b/.test(t)) km.add(21.097);
  else if (/\b(maratona|marathon)\b/.test(t) && !/(eco|ultra|sky)maratona|maratonina|staffetta|trail|dolomiti/.test(t)) km.add(42.195);
  return [...km].filter((n) => n > 0 && n <= 200).sort((a, b) => a - b);
}

// «Sdd --» (sede da definire) e «Sedi Varie --» non sono località estere.
const SEDE_DA_DEFINIRE = /^(sdd|sedi?\s+vari[ae]|da\s+definire|tbd|italia)$/i;

/** Paese della gara (decisione del 7/12/2026): RSM → San Marino; «Località --» → estero senza paese (ZZ); altrimenti Italia. */
export function nazione(r) {
  if (r.sanMarino || /^san marino$/i.test(r.comune ?? '')) return 'SM';
  if (r.senzaProvincia && r.comune && !SEDE_DA_DEFINIRE.test(r.comune.trim())) return ESTERO_SENZA_PAESE;
  return 'IT';
}

/** Riga del calendario → gara per la funzione dev_lettori_importa (null se la tipologia è scartata). */
export function inGara(r) {
  if (SCARTATE.has(r.tipologia) || !(r.tipologia in DISCIPLINA_DI)) return null;
  const paese = nazione(r);
  const italia = paese === 'IT';
  const provincia = italia && r.provincia && REGIONE_DI[r.provincia] ? r.provincia : null;
  const regione = !italia ? null : provincia ? REGIONE_DI[provincia] : r.regioneFidal ? REGIONI_FIDAL[r.regioneFidal] : null;
  const percorsi = distanze(r.circuito);
  const dalNome = percorsi ? [] : kmDalNome(r.nomeFidal);
  return {
    fonte: FONTE,
    codice: r.codice,
    link: r.link,
    slug: slug(r.nomeFidal) || r.codice.toLowerCase(),
    nome: nomeLeggibile(r.nomeFidal),
    data: r.data,
    disciplina: DISCIPLINA_DI[r.tipologia],
    comune: r.comune ? nomeLeggibile(r.comune, { sempre: true }) : null,
    provincia,
    regione,
    nazione: paese,
    circuito: r.circuito && !percorsi ? nomeLeggibile(r.circuito).slice(0, 200) : null,
    percorsi: percorsi ?? dalNome.map((km) => ({ km, nome: NOMI_DISTANZE[km] ?? null })),
    ente: 'FIDAL',
    annullata: /\bANNULLAT[AO]\b/i.test(r.nomeFidal),
    dati: `nome, data, luogo${percorsi ? ', distanze' : dalNome.length ? ', distanze ricavate dal nome' : ''}; tipologia FIDAL «${r.tipologia || 'non indicata'}»; livello ${r.livello.toLowerCase()}`,
  };
}

/** Mesi da leggere: dal mese corrente per `mesi` mesi. */
export function mesiDaLeggere(mesi, oggi = new Date()) {
  const out = [];
  for (let i = 0; i < mesi; i++) {
    const d = new Date(Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth() + i, 1));
    out.push({ anno: d.getUTCFullYear(), mese: d.getUTCMonth() + 1 });
  }
  return out;
}

export default definisciLettore({
  nome: 'fidal',
  fonte: FONTE,
  fonteNome: FONTE_NOME,
  descrizione: 'Calendario FIDAL nazionale e regionale (12 mesi, 2 pagine al mese), poi le schede: nuove, prossimi 45 giorni e a turno le altre',
  opzioni: {
    mesi: { tipo: 'numero', predefinito: 12, descrizione: 'mesi da leggere, dal mese in corso' },
    regioni: { tipo: 'elenco', predefinito: [], descrizione: 'solo queste regioni FIDAL, una pagina ciascuna (es. LOMBARDIA,VENETO); predefinito: tutte in una pagina' },
    'senza-nazionale': { tipo: 'bandiera', descrizione: 'salta il calendario nazionale' },
    schede: { tipo: 'testo', predefinito: 'turno', descrizione: '«turno»: nuove, prossimi 45 giorni e un quarto delle altre; «tutte»: ogni scheda' },
  },

  pagine({ oggi, opzioni }) {
    const sconosciute = opzioni.regioni.filter((r) => !(r in REGIONI_FIDAL));
    if (sconosciute.length) throw new Error(`regioni sconosciute: ${sconosciute.join(', ')} (ammesse: ${Object.keys(REGIONI_FIDAL).join(', ')})`);
    if (!['turno', 'tutte'].includes(opzioni.schede)) throw new Error(`--schede: «turno» oppure «tutte», non «${opzioni.schede}»`);
    const regioni = opzioni.regioni.length ? opzioni.regioni : ['']; // '' = tutte le regioni in una pagina
    const out = [];
    for (const m of mesiDaLeggere(opzioni.mesi, oggi)) {
      const voci = [...(opzioni['senza-nazionale'] ? [] : [{ livello: 'COD', ...m }]), ...regioni.map((regione) => ({ livello: 'REG', regione, ...m }))];
      for (const q of voci) out.push({ ...q, url: urlCalendario(q) });
    }
    return out;
  },

  leggi(html, q, ctx) {
    const { righe, tabella } = leggiPagina(html, q);
    if (!tabella) ctx.segnala('lettura', 'tabella non trovata', { url: q.url });
    const gare = [];
    for (const r of righe) {
      ctx.conta('righe');
      const g = inGara(r);
      ctx.conta(g ? 'tenute' : SCARTATE.has(r.tipologia) ? 'scartate' : 'sconosciute', r.tipologia || '(vuota)');
      if (g) gare.push(g);
    }
    return gare;
  },

  // una gara può stare sia nel nazionale (senza regione) sia nel regionale: una sola, con la regione
  unisci(gare) {
    const perCodice = new Map();
    for (const g of gare) {
      const gia = perCodice.get(g.codice);
      perCodice.set(g.codice, gia ? { ...gia, regione: gia.regione ?? g.regione } : g);
    }
    return [...perCodice.values()];
  },

  completa: completaConSchede,
});
