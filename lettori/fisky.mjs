// Lettore del calendario FISky – Federazione Italiana Skyrunning (https://www.skyrunningitalia.it).
// Pagina «Calendario gare <anno>»: una tabella con una riga per percorso:
//   data (GG/MM/AAAA, a volte «6-8/05/2027») · nome con link al sito della gara · specialità · località (provincia) ·
//   circuito/campionato · «Km 21,8» · «D + 1.280».
// Le righe con la stessa data e lo stesso link (o nome) sono la stessa gara con più percorsi.
// Decisioni del 6/12/2026 (docs/calendario-gare.md del sito):
//   - disciplina «vertical» se la gara ha solo percorsi vertical, altrimenti «sky» (anche SkySnow);
//   - il link del nome è il sito ufficiale della gara;
//   - le gare della Coppa Italia Youth restano come percorsi, segnati come gare giovanili.
import { definisciLettore } from '../lib/lettore.mjs';
import { REGIONE_DI, siglaPaese } from '../lib/territorio.mjs';
import { nomeLeggibile, slug, testo } from '../lib/testo.mjs';

export const FONTE = 'FISKY';
export const FONTE_NOME = 'FISky – calendario federale'; // nome della fonte nella tabella dev_fonti
export const urlCalendario = (anno) => `https://www.skyrunningitalia.it/pages/Calendario-gare-${anno}`;

// Specialità FISky → nome del percorso (grafia ufficiale), senza spazi né maiuscole come chiave.
const SPECIALITA = {
  skyrun: 'SkyRun', skyrace: 'SkyRace', skymarathon: 'SkyMarathon', skyultra: 'SkyUltra',
  vertical: 'Vertical', doppiovertical: 'Doppio Vertical',
  skysnowclassic: 'SkySnow Classic', skysnowvertical: 'SkySnow Vertical',
};
const chiave = (t) => t.toLowerCase().replace(/[^a-z]/g, '');
export const nomeSpecialita = (t) => SPECIALITA[chiave(t)] ?? t.trim();
export const eVertical = (t) => /vertical/i.test(t) && !/sky(?!snow)|ultra|marathon|race|run/i.test(t.replace(/skysnow/gi, ''));

/** «Km   9,8» → 9.8; «D +  1.280» → 1280. */
const numero = (t, sep) => {
  const m = testo(t).match(/(\d[\d.,]*)/);
  if (!m) return null;
  const n = sep === 'migliaia' ? Number(m[1].replace(/\./g, '').replace(',', '.')) : Number(m[1].replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** «17/01/2027» → { inizio: '2027-01-17' }; «6-8/05/2027» → { inizio: '2027-05-06', fine: '2027-05-08' }. */
export function date(t) {
  const m = testo(t).match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, g1, g2, mm, aa] = m;
  const iso = (g) => `${aa}-${mm.padStart(2, '0')}-${g.padStart(2, '0')}`;
  return { inizio: iso(g1), fine: g2 ? iso(g2) : null };
}

// Paese scritto per esteso («Spagna», «CROAZIA») → sigla (campo «nazione», 7/12/2026); null se non è un paese estero.
const paese = (t) => { const p = siglaPaese(t ?? ''); return p && p !== 'IT' ? p : null; };

/**
 * «Carvico (BG)» → comune + provincia; «Badia Moscheta (Firenzuola)» → comune Firenzuola, località Badia Moscheta;
 * «Tarvisio - Fusine» → comune Tarvisio, località Fusine; «Azpeitia - Spagna» → comune Azpeitia, nazione ES;
 * «CROAZIA» → nessun comune, nazione HR.
 */
export function luogo(t) {
  const l = testo(t).replace(/\s+/g, ' ').trim();
  let m = l.match(/^(.*?)\s*\(([A-Z]{2})\)$/);
  if (m) return { comune: m[1].replace(/\s*-\s*/g, ' - ').trim(), provincia: m[2], localita: null, nazione: 'IT' };
  m = l.match(/^(.*?)\s*\(([^)]+)\)$/);
  if (m) {
    const p = paese(m[2]); // «Chamonix (Francia)»
    return p ? { comune: m[1].trim(), provincia: null, localita: null, nazione: p } : { comune: m[2].trim(), provincia: null, localita: m[1].trim(), nazione: 'IT' };
  }
  if (!l) return { comune: null, provincia: null, localita: null, nazione: 'IT' };
  if (paese(l)) return { comune: null, provincia: null, localita: null, nazione: paese(l) };
  const [primo, ...resto] = l.split(/\s+-\s+/);
  const secondo = resto.join(' - ');
  if (secondo && paese(secondo)) return { comune: primo, provincia: null, localita: null, nazione: paese(secondo) };
  return { comune: primo, provincia: null, localita: secondo || null, nazione: 'IT' };
}

/** Estrae le righe (una per percorso) dalla pagina del calendario. */
export function leggiPagina(html) {
  const righe = [];
  for (const [, tr] of html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
    const td = [...tr.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => m[1]);
    if (td.length < 7) continue;
    const d = date(td[0]);
    const nome = testo(td[1]);
    if (!d || !nome) continue;
    const href = (td[1].match(/href="([^"]+)"/) ?? [])[1];
    righe.push({
      ...d,
      nome,
      sito: href && /^https?:\/\//.test(href) ? href.trim() : null,
      specialita: testo(td[2]),
      ...luogo(td[3]),
      circuito: testo(td[4]) || null,
      km: numero(td[5]),
      dislivello: numero(td[6], 'migliaia'),
    });
  }
  return righe;
}

const giovanile = (r) => /youth/i.test(r.circuito ?? '');

/** Righe della stessa gara (stessa data e stesso sito, o stesso nome se manca il sito) → una gara per dev_lettori_importa. */
export function inGare(righe, link) {
  const gruppi = new Map();
  for (const r of righe) {
    const k = `${r.inizio}|${r.sito ?? slug(r.nome)}`;
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(r);
  }
  return [...gruppi.values()].map((rr) => {
    const nome = rr.map((r) => r.nome).sort((a, b) => a.length - b.length)[0]; // «Sky del Canto» e non «Sky del Canto 13K»
    const p = rr[0];
    const adulti = rr.filter((r) => !giovanile(r));
    const circuiti = [...new Set((adulti.length ? adulti : rr).map((r) => r.circuito).filter(Boolean))];
    const s = slug(nome);
    return {
      fonte: FONTE,
      codice: `${p.inizio.slice(0, 4)}-${s}`.slice(0, 90),
      link,
      slug: s,
      nome: nomeLeggibile(nome),
      data: p.inizio,
      data_fine: rr.map((r) => r.fine).find(Boolean) ?? null,
      disciplina: rr.every((r) => eVertical(r.specialita)) ? 'vertical' : 'sky',
      comune: p.comune,
      localita: p.localita,
      provincia: p.nazione === 'IT' && p.provincia && REGIONE_DI[p.provincia] ? p.provincia : null,
      regione: p.nazione === 'IT' && p.provincia ? REGIONE_DI[p.provincia] ?? null : null,
      nazione: p.nazione,
      circuito: circuiti.join(' · ').slice(0, 200) || null,
      sito_ufficiale: rr.map((r) => r.sito).find(Boolean) ?? null,
      ente: 'FISky',
      annullata: rr.some((r) => /annullat/i.test(r.nome)),
      percorsi: rr
        .filter((r) => r.km)
        .map((r) => ({
          km: r.km,
          dislivello: r.dislivello,
          nome: giovanile(r) ? `${nomeSpecialita(r.specialita)} giovani` : nomeSpecialita(r.specialita),
          requisiti: giovanile(r) ? 'Gara giovanile (categorie Youth A e B)' : null,
        })),
      dati: 'nome, data, luogo, specialità, distanza, dislivello, sito ufficiale, circuito',
    };
  });
}

export default definisciLettore({
  nome: 'fisky',
  fonte: FONTE,
  fonteNome: FONTE_NOME,
  descrizione: 'Calendario FISky dell\'anno in corso e del successivo, solo gare non concluse',

  // il calendario dell'anno dopo può non esistere ancora: pagina facoltativa (se manca è un avviso, non un errore)
  pagine({ oggi }) {
    const anno = oggi.getUTCFullYear();
    return [{ url: urlCalendario(anno), anno }, { url: urlCalendario(anno + 1), anno: anno + 1, facoltativa: true }];
  },

  // solo le gare dell'anno della pagina e non ancora concluse (come FIDAL, che parte dal mese in corso)
  leggi(html, { url, anno }, ctx) {
    const oggiIso = ctx.oggi.toISOString().slice(0, 10);
    const righe = leggiPagina(html).filter((r) => r.inizio.startsWith(String(anno)) && (r.fine ?? r.inizio) >= oggiIso);
    const gare = inGare(righe, url);
    ctx.conta('righe', anno, righe.length);
    ctx.conta('senza_km', null, righe.filter((r) => !r.km).length);
    ctx.conta('senza_sito', null, gare.filter((g) => !g.sito_ufficiale).length);
    return gare;
  },
});
