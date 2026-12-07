// Lettore di Wedosport (https://www.wedosport.net), piattaforma d'iscrizione e cronometraggio (soprattutto trail).
// 1. Pagina «Iscrizioni aperte» (/iscrizioni.cfm): un riquadro per evento con nome · data («Domenica, 20 Dicembre 2026»
//    o «dal 06 al 07 Febbraio 2027») · luogo «Comune (PR)» · sport · circuiti · percorsi «Nome  21.00 KM, 350m D+/D-».
// 2. Scheda dell'evento (/<codice>): SOLO i dati strutturati schema.org «SportsEvent» (organizzatore, sito ufficiale,
//    nazione, stato) e i file della sezione «Download» (regolamento). NON si leggono i recapiti della sezione
//    «Informazioni» (telefoni, email, nomi di persone).
// Decisioni del 7/12/2026 (docs/calendario-gare.md del sito):
//   - termini d'uso verificati (nessun divieto); il robots.txt vieta /res/ e /restapi/, che non si leggono;
//   - solo sport di corsa: Trail Running, SkyRunning, Corsa su strada, Corsa in montagna; il resto si scarta;
//   - percorsi non competitivi, camminate, dog trail e pacer esclusi; evento solo non competitivo: scartato;
//   - gare all'estero tenute con il campo «nazione» (sigla del paese dalla scheda; sul sito la dicitura «Estero»).
import { definisciLettore } from '../lib/lettore.mjs';
import { piattaforma, pulisciUrl, tipoAllegato } from '../lib/indirizzi.mjs';
import { ESTERO_SENZA_PAESE, PAESI, REGIONE_DI, codicePaese, siglaCapoluogo } from '../lib/territorio.mjs';
import { nomeLeggibile, slug, testo } from '../lib/testo.mjs';

export const FONTE = 'WEDOSPORT';
export const FONTE_NOME = 'Wedosport'; // nome della fonte nella tabella dev_fonti (= colonna «Fonte» del CSV)
export const SITO = 'https://www.wedosport.net';
export const PAGINA = `${SITO}/iscrizioni.cfm`;

const MESI = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 };
const iso = (g, m, a) => `${a}-${String(m).padStart(2, '0')}-${String(g).padStart(2, '0')}`;

/** «Domenica, 20 Dicembre 2026» → { inizio, fine: null }; «dal 06 al 07 Febbraio 2027» e «dal 30 Aprile al 02 Maggio 2027» → { inizio, fine }. */
export function date(t) {
  const s = testo(t).toLowerCase();
  let m = s.match(/dal\s+(\d{1,2})(?:\s+([a-z]+))?(?:\s+(\d{4}))?\s+al\s+(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (m) {
    const [, g1, m1, a1, g2, m2, a2] = m;
    const mese2 = MESI[m2];
    const mese1 = m1 ? MESI[m1] : mese2;
    if (!mese1 || !mese2) return null;
    const anno1 = a1 ?? (mese1 > mese2 ? String(Number(a2) - 1) : a2); // «dal 31 Dicembre al 02 Gennaio 2027»
    return { inizio: iso(g1, mese1, anno1), fine: iso(g2, mese2, a2) };
  }
  m = s.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  return m && MESI[m[2]] ? { inizio: iso(m[1], MESI[m[2]], m[3]), fine: null } : null;
}

/**
 * «Fossano (CN)» → comune + provincia; «Valmanera fraz. di Asti (AT)» → comune Asti, località Valmanera;
 * «Trento» (capoluogo senza sigla) → provincia TN; sigla che non è una provincia italiana («Garmisch (DE)») → nazione DE
 * (ZZ se non è nemmeno un paese conosciuto). Sigle uguali per provincia e paese («Lugano (CH)» = Chieti?) le risolve la scheda.
 */
export function luogo(t) {
  const l = testo(t);
  const m = l.match(/^(.*?)\s*\(([A-Za-z]{2})\)$/);
  let comune = (m ? m[1] : l).trim();
  const sigla = m ? m[2].toUpperCase() : siglaCapoluogo(comune);
  const estero = Boolean(m) && !REGIONE_DI[sigla];
  const nazione = !estero ? 'IT' : PAESI[sigla] ? sigla : ESTERO_SENZA_PAESE;
  let localita = null;
  const f = comune.match(/^(.+?)\s+fraz(?:ione|\.)?\s+di\s+(.+)$/i);
  if (f) [localita, comune] = [f[1].trim(), f[2].trim()];
  return { comune: comune || null, localita, provincia: estero ? null : sigla ?? null, nazione };
}

/** «TDP CLASSIC TRAIL  21.00 KM, 350m D+/D-» → { nome, km: 21, dislivello: 350 }; senza distanza → km null. */
export function percorso(t) {
  const s = testo(String(t).replace(/&#9679;?|●/g, ' '));
  const m = s.match(/^(.*?)\s+(\d+(?:[.,]\d+)?)\s*KM\b(?:\s*,\s*(\d[\d.]*)\s*m\s*D\+)?/i);
  if (!m) return { nome: s, km: null, dislivello: null };
  const km = Math.round(Number(m[2].replace(',', '.')) * 1000) / 1000;
  return { nome: m[1].trim(), km: km > 0 && km < 1000 ? km : null, dislivello: m[3] ? Number(m[3].replace(/\./g, '')) : null };
}

// Sport di Wedosport → disciplina del calendario (gli altri sport si scartano).
const SPORT = {
  'trail running': 'trail', skyrunning: 'sky', 'corsa su strada': 'strada', 'corsa in montagna': 'trail',
  'corsa campestre': 'cross', cross: 'cross', 'tower running': 'tower',
};
const VERTICAL = /vertical|verticale|vertikal|\bkv\b|cronoscalata/i;
// percorsi da non mettere in calendario
const NON_COMPETITIVO = /non[\s-]*competitiv|camminat|ludic|nordic|\bwalk|trekking|\bhik(e|ing)\b|\bdog\b|canicross|pacer|tutto il circuito|passeggiat|\bkids?\b|bambin|baby|giovanil|esordient|youth|staffett|relay/i;
// eventi interi da non mettere in calendario
const EVENTO_NON_COMPETITIVO = /non[\s-]*competitiv|allenamento/i;

export const disciplinaDaSport = (sport) => SPORT[testo(sport).toLowerCase()] ?? null;

/** Disciplina dallo sport, corretta dal nome: vertical (nome o circuito «vertical» e solo percorsi brevi), sky («sky» nel nome). */
export function disciplina(sport, nome, percorsi = [], circuito = '') {
  const base = disciplinaDaSport(sport);
  if (!base) return null;
  if (VERTICAL.test(`${nome} ${circuito}`) && percorsi.filter((p) => p.km).every((p) => p.km <= 6)) return 'vertical';
  if (/sky/i.test(nome)) return 'sky';
  return base;
}

// Nomi: si sistemano le maiuscole solo se sono più parole (una sigla come «UTLAC» resta com'è).
const leggibile = (t) => (/\s/.test(t.trim()) ? nomeLeggibile(t) : testo(t));

/** «11° Trail del Pescatore» → «Trail del Pescatore»; «Elba Trail Edizione XVII» → «Elba Trail». */
export const nomePulito = (t) =>
  testo(t).replace(/^\d{1,3}\s*[°^ªº]\s*/, '').replace(/\s+edizione\s+[ivxlcdm\d]+$/i, '').replace(/\s+(19|20)\d\d$/, '').trim();

/** HTML della pagina «Iscrizioni aperte» → righe grezze, una per evento. Esportata per i test. */
export function leggiPagina(html) {
  const righe = [];
  for (const blocco of html.split('<div class="row riga_volantino').slice(1)) {
    const link = (blocco.match(/<a href="(https:\/\/www\.wedosport\.net\/[^"?#]+)"/) ?? [])[1];
    const nome = testo((blocco.match(/<b style="font-size:1em">(.*?)<\/b>/s) ?? [])[1]);
    if (!link || !nome) continue;
    const quando = date((blocco.match(/<h3[^>]*>(.*?)<\/h3>/s) ?? [])[1] ?? '');
    righe.push({
      codice: link.slice(SITO.length + 1),
      link,
      nome,
      inizio: quando?.inizio ?? null,
      fine: quando?.fine ?? null,
      ...luogo((blocco.match(/<h4[^>]*>(.*?)<\/h4>/s) ?? [])[1] ?? ''),
      sport: testo((blocco.match(/<h5[^>]*>(.*?)<\/h5>/s) ?? [])[1]),
      stato: [...blocco.matchAll(/<span class="badge[^"]*status_iscrizioni[^"]*"[^>]*>(.*?)<\/span>/gs)].map((x) => testo(x[1])).join(' · '),
      circuiti: [...blocco.matchAll(/vedi_circuito\.cfm[^>]*>(.*?)<\/a>/gs)].map((x) => testo(x[1])).filter(Boolean),
      percorsi: [...blocco.matchAll(/<p[^>]*class="volantino-iscr-gare"[^>]*>(.*?)<\/p>/gs)]
        .filter((x) => !/elenco iscritti|lista_iscritti/i.test(x[1]))
        .map((x) => percorso(x[1])),
    });
  }
  return righe;
}

const competitivo = (p) => !NON_COMPETITIVO.test(p.nome);

/** Perché la riga non va in calendario (null = va bene). */
export function motivoScarto(r, oggiIso = '0000-00-00') {
  if (!r.inizio) return 'senza data';
  if ((r.fine ?? r.inizio) < oggiIso) return 'conclusa';
  if (!disciplinaDaSport(r.sport)) return `sport: ${r.sport || '?'}`;
  if (EVENTO_NON_COMPETITIVO.test(r.nome)) return 'non competitiva';
  if (r.percorsi.length && !r.percorsi.some(competitivo)) return 'non competitiva';
  return null;
}

/** Riga grezza (già accettata da motivoScarto) → gara nel formato del contratto. Esportata per i test. */
export function inGara(r) {
  const nome = nomePulito(r.nome) || r.nome;
  const percorsi = [];
  for (const p of r.percorsi.filter(competitivo)) {
    if (!p.km || percorsi.some((q) => q.km === p.km && q.dislivello === p.dislivello)) continue; // «Singolo»/«Coppia» uguali
    percorsi.push({ km: p.km, dislivello: p.dislivello, nome: p.nome || null }); // nome come sul sito («CMUR 70»)
  }
  const iscrizioniAltrove = /portale|sul posto/i.test(r.stato);
  const circuito = r.circuiti.join(' · ').slice(0, 200) || null;
  const s = slug(nome);
  return {
    fonte: FONTE,
    codice: r.codice.slice(0, 100),
    link: r.link,
    slug: s,
    nome: leggibile(nome),
    data: r.inizio,
    data_fine: r.fine,
    disciplina: disciplina(r.sport, nome, percorsi, circuito ?? ''),
    comune: r.comune,
    localita: r.localita,
    provincia: r.provincia,
    regione: r.provincia ? REGIONE_DI[r.provincia] ?? null : null,
    nazione: r.nazione,
    circuito,
    iscrizioni_link: iscrizioniAltrove ? null : `${r.link}/iscrizioni`,
    iscrizioni_piattaforma: iscrizioniAltrove ? null : 'WeDoSport',
    annullata: /annullat/i.test(`${r.nome} ${r.stato}`),
    percorsi,
    dati: `nome, data, luogo, disciplina${percorsi.length ? ', distanze, dislivello' : ''}${r.circuiti.length ? ', circuito' : ''}${iscrizioniAltrove ? '' : ', pagina d\'iscrizione'}`,
  };
}

// Organizzatore: si prende solo se è una società o un ente, mai un nome di persona.
const SOCIETA = /\bssd|\b(?:a\.?\s?s\.?\s?(?:c\.?\s?)?d|s\.?\s?s\.?\s?d|a\.?\s?p\.?\s?s|g\.?\s?s|u\.?\s?s|onlus|odv|s\.?\s?r\.?\s?l|cai)\b|polisportiv|associazion|pro\s?loco|atletic|athlet|team|club|sport|run|trail|podist|comitat|grupp|comune|consorzi|fondazion|unione|circolo|societ|federazion|fidal|uisp|outdoor|event|alpin|montagn|maraton|marathon/i;
export const eSocieta = (t) => SOCIETA.test(t ?? '');

const TIPI_FILE = [[/regolament/i, 'Regolamento'], [/volantin|locandin|flyer|brochure/i, 'Volantino'], [/percors|mappa|altimetri|gpx|traccia/i, 'Percorso']];

/** Dati schema.org «SportsEvent» della scheda (JSON tollerante: virgole in più, o in mancanza espressioni regolari). */
function eventoSchema(html) {
  const blocco = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => m[1]).find((b) => /"SportsEvent"/.test(b));
  if (!blocco) return null;
  for (const t of [blocco, blocco.replace(/,(\s*[\]}])/g, '$1')]) {
    try { return JSON.parse(t); } catch { /* si prova la versione pulita, poi le espressioni regolari */ }
  }
  const campo = (re) => (blocco.match(re) ?? [])[1] ?? null;
  return {
    eventStatus: campo(/"eventStatus"\s*:\s*"([^"]*)"/),
    organizer: { name: campo(/"organizer"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]*)"/), url: campo(/"organizer"\s*:\s*\{[^}]*"url"\s*:\s*"([^"]*)"/) },
    location: { address: { addressCountry: campo(/"addressCountry"\s*:\s*"([^"]*)"/) } },
  };
}

/** HTML della scheda → { nazione, annullata, organizzatore, sito_ufficiale, allegati } oppure null se non è una scheda evento. */
export function leggiScheda(html) {
  const e = eventoSchema(html);
  if (!e) return null;
  const org = e.organizer ?? {};
  const nomeOrg = testo(org.name ?? '');
  const sito = org.url ? pulisciUrl(String(org.url)) : null;
  const sitoValido = sito && !/wedosport\.net/i.test(new URL(sito).hostname) && !piattaforma(sito) ? sito : null;
  const i = html.indexOf('data-nome="download"');
  const download = i < 0 ? '' : html.slice(i).split('data-nome="servizi"')[0];
  const allegati = [];
  for (const [, li] of download.matchAll(/<li class="file-item">(.*?)<\/li>/gs)) {
    const href = (li.match(/href="([^"]+)"/) ?? [])[1];
    const link = href ? pulisciUrl(new URL(href, SITO).toString()) : null;
    if (!link || allegati.some((a) => a.link === link)) continue;
    const etichetta = testo((li.match(/<span class="file-name">(.*?)<\/span>/s) ?? [])[1]);
    allegati.push({ tipo: (TIPI_FILE.find(([re]) => re.test(etichetta)) ?? [])[1] ?? tipoAllegato(link), link });
  }
  return {
    nazione: codicePaese(e.location?.address?.addressCountry),
    annullata: /cancel/i.test(e.eventStatus ?? ''),
    organizzatore: nomeOrg && eSocieta(nomeOrg) ? nomeOrg : null,
    organizzatore_scartato: Boolean(nomeOrg) && !eSocieta(nomeOrg),
    sito_ufficiale: sitoValido,
    allegati,
  };
}

/** Paese della scheda (più sicuro della sigla dell'elenco: «(CH)» è Chieti o la Svizzera?); all'estero niente provincia e regione. */
export function applicaNazione(g, nazione) {
  if (!nazione || nazione === g.nazione) return g;
  g.nazione = nazione;
  if (nazione !== 'IT') { g.provincia = null; g.regione = null; }
  return g;
}

/** Seconda passata: la scheda di ogni gara (paese, organizzatore, sito, regolamento). */
async function completa(gare, ctx) {
  await ctx.leggiPagine(gare.map((g) => ({ url: g.link, gara: g })), (html, { gara: g }) => {
    const s = leggiScheda(html);
    if (!s) throw new Error('scheda senza dati schema.org');
    applicaNazione(g, s.nazione);
    const presi = [];
    if (s.organizzatore) { g.organizzatore = s.organizzatore; presi.push('organizzatore'); }
    if (s.organizzatore_scartato) ctx.conta('organizzatore_non_preso');
    if (s.sito_ufficiale) { g.sito_ufficiale = s.sito_ufficiale; presi.push('sito'); ctx.conta('con_sito'); }
    if (s.allegati.length) { g.allegati = s.allegati; presi.push('allegati'); ctx.conta('con_allegati'); }
    if (s.annullata) { g.annullata = true; ctx.conta('annullate'); }
    if (presi.length) g.dati = `${g.dati}; dalla scheda Wedosport: ${presi.join(', ')}`;
  });
  for (const g of gare) if (g.nazione !== 'IT') ctx.conta('estero', g.nazione);
  return gare;
}

export default definisciLettore({
  nome: 'wedosport',
  fonte: FONTE,
  fonteNome: FONTE_NOME,
  descrizione: 'Gare di corsa con iscrizioni su Wedosport (pagina «Iscrizioni aperte») e scheda di ogni gara',
  pagine: () => [{ url: PAGINA }],
  leggi(html, pagina, ctx) {
    const oggiIso = ctx.oggi.toISOString().slice(0, 10);
    const righe = leggiPagina(html);
    ctx.conta('eventi', null, righe.length);
    const gare = [];
    for (const r of righe) {
      const motivo = motivoScarto(r, oggiIso);
      if (motivo) ctx.conta('scartate', motivo.startsWith('sport:') ? r.sport || '?' : motivo);
      else gare.push(inGara(r));
    }
    ctx.conta('senza_km', null, gare.filter((g) => !g.percorsi.length).length);
    return gare;
  },
  completa,
});
