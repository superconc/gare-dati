// Lettore del calendario FIDAL (https://www.fidal.it/calendario.php).
// Decisioni del 5/12/2026 (docs/calendario-gare.md del sito, «Decisioni sul lettore FIDAL»):
//   - calendario nazionale (livello COD, con le internazionali) + regionale (livello REG) di tutte le regioni, 12 mesi avanti;
//   - tipologie tenute: strada, ultramaratona (→ strada), montagna e trail (→ trail), cross (→ cross), tipologia vuota
//     (→ senza disciplina, da classificare in /admin/); scartate pista, indoor, outdoor, marcia, nordic walking.
import { scarica } from '../lib/http.mjs';
import { REGIONE_DI, REGIONI_FIDAL } from '../lib/territorio.mjs';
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
    const link = a[1].replace(/^http:/, 'https:');
    const codice = link.split('/').pop();
    const circuito = testo((td[3].match(/<font[^>]*>(.*?)<\/font>/s) ?? [])[1]);
    const livello = (td[2].match(/title="([^"]+)"/) ?? [])[1] ?? testo(td[2]);
    const localita = testo(td[5]).replace(/\s*-{2,}\s*$/, ''); // «Belgrado --»: località estera senza provincia
    // «Gussago (BS)» oppure, a volte, «Roma RM»
    const lp = localita.match(/^(.*?)\s*\(([A-Z]{2})\)\s*$/) ?? localita.match(/^(.*?\S)\s+([A-Z]{2})$/);
    righe.push({
      codice,
      link,
      nomeFidal: testo(a[2]),
      // l'anno è quello della pagina; una data di gennaio su una pagina di dicembre appartiene all'anno dopo
      data: `${mm < mese ? anno + 1 : anno}-${String(mm).padStart(2, '0')}-${String(gg).padStart(2, '0')}`,
      livello: testo(livello),
      tipologia: testo(td[4]).toUpperCase(),
      comune: lp ? lp[1] : localita || null,
      provincia: lp ? lp[2] : null,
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

/** Riga del calendario → gara per la funzione dev_lettori_importa (null se la tipologia è scartata). */
export function inGara(r) {
  if (SCARTATE.has(r.tipologia) || !(r.tipologia in DISCIPLINA_DI)) return null;
  const provincia = r.provincia && REGIONE_DI[r.provincia] ? r.provincia : null;
  const regione = provincia ? REGIONE_DI[provincia] : r.regioneFidal ? REGIONI_FIDAL[r.regioneFidal] : null;
  const percorsi = distanze(r.circuito);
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
    circuito: r.circuito && !percorsi ? nomeLeggibile(r.circuito).slice(0, 200) : null,
    percorsi: percorsi ?? [],
    ente: 'FIDAL',
    annullata: /\bANNULLAT[AO]\b/i.test(r.nomeFidal),
    dati: `nome, data, luogo${percorsi ? ', distanze' : ''}; tipologia FIDAL «${r.tipologia || 'non indicata'}»; livello ${r.livello.toLowerCase()}`,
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

/**
 * Giro completo: legge le pagine, tiene le tipologie volute, toglie i doppioni (una gara può stare sia nel nazionale
 * sia nel regionale). Restituisce { gare, rapporto }.
 */
export async function leggiFidal({ mesi = 12, regioni = Object.keys(REGIONI_FIDAL), nazionale = true, log = () => {} } = {}) {
  const richieste = [];
  for (const m of mesiDaLeggere(mesi)) {
    if (nazionale) richieste.push({ livello: 'COD', ...m });
    for (const regione of regioni) richieste.push({ livello: 'REG', regione, ...m });
  }
  const perCodice = new Map();
  const rapporto = { pagine: richieste.length, pagine_lette: 0, errori: [], righe: 0, scartate: {}, sconosciute: {}, tenute: {} };
  for (const [i, q] of richieste.entries()) {
    const url = urlCalendario(q);
    try {
      const { righe, tabella } = leggiPagina(await scarica(url), q);
      rapporto.pagine_lette++;
      if (!tabella) rapporto.errori.push(`${url}: tabella non trovata`);
      for (const r of righe) {
        rapporto.righe++;
        const g = inGara(r);
        const conta = (k) => { rapporto[k][r.tipologia || '(vuota)'] = (rapporto[k][r.tipologia || '(vuota)'] ?? 0) + 1; };
        if (!g) { conta(SCARTATE.has(r.tipologia) ? 'scartate' : 'sconosciute'); continue; }
        conta('tenute');
        const gia = perCodice.get(g.codice);
        // nel nazionale manca la regione: se la stessa gara compare anche nel regionale si completa
        perCodice.set(g.codice, gia ? { ...gia, regione: gia.regione ?? g.regione } : g);
      }
    } catch (e) {
      rapporto.errori.push(e.message);
    }
    if ((i + 1) % 20 === 0) log(`${i + 1}/${richieste.length} pagine, ${perCodice.size} gare`);
  }
  return { gare: [...perCodice.values()], rapporto };
}
