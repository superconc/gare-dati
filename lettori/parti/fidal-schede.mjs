// Scheda della singola gara su fidal.it (https://www.fidal.it/calendario/<nome>/<codice>), decisione del 6/12/2026.
// Righe «etichetta → valore» (<td><b>Etichetta</b></td><td>valore</td>). Si prendono SOLO:
//   - distanze: riga in corsivo sotto il titolo (gare nazionali, «21.0975km»), altrimenti dal nome;
//   - Organizzatore: nome della società;
//   - Sito web: se è una piattaforma d'iscrizione va in iscrizioni_link, altrimenti è il sito della gara;
//   - Informazioni e Allegati: volantino e regolamento in PDF (calendario.fidal.it/files/…).
// NON si prendono Email, Altre info, Organizzazione/Responsabile: contengono nomi, telefoni ed email di persone.
import { distanze, kmDalNome } from '../fidal.mjs';
import { piattaforma, pulisciUrl, tipoAllegato } from '../../lib/indirizzi.mjs';
import { testo } from '../../lib/testo.mjs';

export { piattaforma, tipoAllegato } from '../../lib/indirizzi.mjs';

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

// Quali schede leggere (decisione del 7/12/2026, per alleggerire il giro: circa 380 pagine a settimana invece di 1.180).
// Ogni giro legge la scheda delle gare:
//   - nuove (codice mai letto) o con la data cambiata: subito;
//   - dei prossimi 45 giorni: ogni settimana (iscrizioni, allegati e sito cambiano soprattutto a ridosso della gara);
//   - più lontane: a turno, un quarto per settimana (ognuna riletta ogni 4 settimane), e comunque se l'ultima lettura ha
//     più di 35 giorni (per esempio dopo un giro saltato).
// Le gare saltate restano nel database con i dati della scheda già importati: l'importazione non cancella i campi che
// mancano. L'elenco delle schede lette sta in ctx.stato.schede (solo codice, data della gara, giorno della lettura e nomi
// dei campi presi); il motore lo salva dopo un invio riuscito al database, uno per ambiente perché descrive ciò che
// quel database ha già ricevuto: rapporti/dev/fidal-stato.json (test) e rapporti/prod/fidal-stato.json (produzione).
export const GIORNI_VICINI = 45;
export const TURNI = 4;
export const GIORNI_MASSIMI = 35;

const GIORNO = 86_400_000;
const iso = (d) => d.toISOString().slice(0, 10);
const traGiorni = (d, n) => iso(new Date(d.getTime() + n * GIORNO));
const dataIt = (s) => { const [a, m, g] = s.split('-'); return `${Number(g)}/${Number(m)}/${a}`; };

/** Turno fisso della gara (0-3), dal codice: le gare lontane si dividono in quattro gruppi quasi uguali. */
export function turno(codice) {
  let x = 0;
  for (const c of String(codice)) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x % TURNI;
}
/** Turno della settimana di `oggi` (settimane contate dal 1/1/1970). */
export const turnoDellaSettimana = (oggi) => Math.floor(oggi.getTime() / (7 * GIORNO)) % TURNI;

/** Perché leggere oggi la scheda della gara `g` (voce = ultima lettura salvata); null = si salta. */
export function motivoScheda(g, voce, { oggi, tutte = false }) {
  if (tutte) return 'tutte';
  if (!voce) return 'nuova';
  if (voce.data !== g.data) return 'data cambiata';
  if (g.data <= traGiorni(oggi, GIORNI_VICINI)) return 'vicina';
  if (turno(g.codice) === turnoDellaSettimana(oggi)) return 'turno';
  if (!voce.letta || voce.letta < traGiorni(oggi, -GIORNI_MASSIMI)) return 'scaduta';
  return null;
}

/** «dati» della gara: cosa è stato preso dalla scheda e quando (anche per le gare saltate, dall'ultima lettura). */
function scriviDati(g, voce) {
  if (voce?.presi?.length) g.dati = `${g.dati}; dalla scheda FIDAL (letta il ${dataIt(voce.letta)}): ${voce.presi.join(', ')}`;
}

/**
 * Fase «completamento» del lettore FIDAL: apre col motore (ctx.leggiPagine) la scheda delle gare non ancora passate
 * scelte da motivoScheda e completa percorsi (solo se mancano), organizzatore, sito, pagina d'iscrizione, allegati.
 * Un errore su una scheda non ferma il giro: il motore lo registra tra i problemi.
 */
export async function completaConSchede(gare, ctx) {
  const oggiIso = iso(ctx.oggi);
  const schede = (ctx.stato.schede ??= {});
  const tutte = ctx.opzioni.schede === 'tutte';
  const daLeggere = [];
  for (const g of gare) {
    if (!g.link || !g.data || g.data < oggiIso) continue;
    const motivo = motivoScheda(g, schede[g.codice], { oggi: ctx.oggi, tutte });
    ctx.conta('schede', motivo ?? 'saltate');
    if (motivo) daLeggere.push({ url: g.link, gara: g });
    else scriviDati(g, schede[g.codice]);
  }
  const lette = new Set();
  await ctx.leggiPagine(daLeggere, (html, { gara: g }) => {
    const s = leggiScheda(html, g.nome);
    if (!s) throw new Error('scheda senza titolo');
    const presi = [];
    if (!g.percorsi?.length && s.km.length) {
      g.percorsi = s.km.map((km) => ({ km, nome: NOMI_DISTANZE[km] ?? null }));
      presi.push('distanze');
      ctx.conta('con_km');
    }
    if (s.organizzatore) { g.organizzatore = s.organizzatore; presi.push('organizzatore'); }
    if (s.sito_ufficiale) { g.sito_ufficiale = s.sito_ufficiale; presi.push('sito'); ctx.conta('con_sito'); }
    if (s.iscrizioni_link) {
      g.iscrizioni_link = s.iscrizioni_link;
      g.iscrizioni_piattaforma = s.iscrizioni_piattaforma;
      presi.push('pagina d\'iscrizione');
      ctx.conta('con_iscrizioni');
    }
    if (s.allegati.length) { g.allegati = s.allegati; presi.push('allegati'); ctx.conta('con_allegati'); }
    schede[g.codice] = { data: g.data, letta: oggiIso, presi };
    lette.add(g.codice);
    scriviDati(g, schede[g.codice]);
  });
  // scheda non disponibile oggi: resta valida l'ultima lettura (che verrà ritentata al prossimo giro se era nuova)
  for (const { gara: g } of daLeggere) if (!lette.has(g.codice)) scriviDati(g, schede[g.codice]);
  // via le gare già passate
  for (const [codice, v] of Object.entries(schede)) if (!v?.data || v.data < oggiIso) delete schede[codice];
  return gare;
}
