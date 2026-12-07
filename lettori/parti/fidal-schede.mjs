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

/**
 * Fase «completamento» del lettore FIDAL: apre col motore (ctx.leggiPagine) la scheda di ogni gara non ancora passata e
 * completa percorsi (solo se mancano), organizzatore, sito, pagina d'iscrizione, allegati. Un errore su una scheda non
 * ferma il giro: il motore lo registra tra i problemi.
 */
export async function completaConSchede(gare, ctx) {
  const oggiIso = ctx.oggi.toISOString().slice(0, 10);
  const daLeggere = gare.filter((g) => g.link && g.data && g.data >= oggiIso);
  await ctx.leggiPagine(daLeggere.map((g) => ({ url: g.link, gara: g })), (html, { gara: g }) => {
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
    if (presi.length) g.dati = `${g.dati}; dalla scheda FIDAL: ${presi.join(', ')}`;
  });
  return gare;
}
