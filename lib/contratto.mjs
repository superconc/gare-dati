// Contratto comune: forma di una gara che ogni lettore deve consegnare a dev_lettori_importa.
// Il motore (lib/motore.mjs) scarta e segnala le gare che non lo rispettano: al database arrivano solo gare valide.

export const DISCIPLINE = new Set(['strada', 'trail', 'sky', 'vertical', 'tower', 'cross']);

/** Campi ammessi (un nome scritto male è un errore, non un campo ignorato). */
export const CAMPI = new Set([
  'fonte', 'codice', 'link', 'slug', 'nome', 'data', 'data_fine', 'disciplina', 'comune', 'localita', 'provincia',
  'regione', 'nazione', 'circuito', 'sito_ufficiale', 'organizzatore', 'iscrizioni_link', 'iscrizioni_piattaforma', 'allegati',
  'ente', 'annullata', 'percorsi', 'dati',
]);
const OBBLIGATORI = ['fonte', 'codice', 'nome', 'data', 'dati'];
const CAMPI_PERCORSO = new Set(['km', 'dislivello', 'nome', 'requisiti', 'orario', 'iscrizione_link']);

const vuoto = (v) => v === null || v === undefined;
const eData = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; // niente 30 febbraio
};
const eUrl = (v) => typeof v === 'string' && /^https?:\/\/[^\s]+$/i.test(v);
const eTesto = (v) => typeof v === 'string' && v.trim() !== '';

/** Problemi della gara rispetto al contratto ([] = valida). */
export function verificaGara(g, { fonte } = {}) {
  if (!g || typeof g !== 'object' || Array.isArray(g)) return ['non è un oggetto'];
  const p = [];
  for (const k of Object.keys(g)) if (!CAMPI.has(k)) p.push(`campo sconosciuto «${k}»`);
  for (const k of OBBLIGATORI) if (!eTesto(g[k])) p.push(`manca ${k}`);
  if (fonte && g.fonte !== fonte) p.push(`fonte «${g.fonte}» invece di «${fonte}»`);
  if (eTesto(g.codice) && g.codice.length > 100) p.push('codice oltre 100 caratteri');
  if (!vuoto(g.data) && !eData(g.data)) p.push(`data non valida «${g.data}»`);
  if (!vuoto(g.data_fine) && (!eData(g.data_fine) || g.data_fine < g.data)) p.push(`data_fine non valida «${g.data_fine}»`);
  if (!vuoto(g.disciplina) && !DISCIPLINE.has(g.disciplina)) p.push(`disciplina sconosciuta «${g.disciplina}»`);
  for (const k of ['link', 'sito_ufficiale', 'iscrizioni_link']) if (!vuoto(g[k]) && !eUrl(g[k])) p.push(`${k} non è un indirizzo web`);
  for (const k of ['slug', 'comune', 'localita', 'provincia', 'regione', 'circuito', 'organizzatore', 'iscrizioni_piattaforma', 'ente']) {
    if (!vuoto(g[k]) && typeof g[k] !== 'string') p.push(`${k} non è testo`);
  }
  // nazione: sigla a due lettere (IT, CH, ES…; ZZ = estero senza paese); se manca vale IT. All'estero niente provincia o regione.
  if (!vuoto(g.nazione) && !(typeof g.nazione === 'string' && /^[A-Z]{2}$/.test(g.nazione))) p.push(`nazione non valida «${g.nazione}»`);
  if (!vuoto(g.nazione) && g.nazione !== 'IT' && (!vuoto(g.provincia) || !vuoto(g.regione))) p.push('provincia o regione italiana per una gara all\'estero');
  if (!vuoto(g.annullata) && typeof g.annullata !== 'boolean') p.push('annullata non è vero/falso');
  if (!vuoto(g.percorsi)) {
    if (!Array.isArray(g.percorsi)) p.push('percorsi non è un elenco');
    else g.percorsi.forEach((x, i) => {
      if (!x || typeof x !== 'object') return p.push(`percorso ${i + 1} non è un oggetto`);
      for (const k of Object.keys(x)) if (!CAMPI_PERCORSO.has(k)) p.push(`percorso ${i + 1}: campo sconosciuto «${k}»`);
      if (!vuoto(x.km) && !(typeof x.km === 'number' && x.km > 0 && x.km < 1000)) p.push(`percorso ${i + 1}: km non valido «${x.km}»`);
      if (!vuoto(x.dislivello) && !(Number.isInteger(x.dislivello) && x.dislivello >= 0)) p.push(`percorso ${i + 1}: dislivello non valido «${x.dislivello}»`);
    });
  }
  if (!vuoto(g.allegati)) {
    if (!Array.isArray(g.allegati)) p.push('allegati non è un elenco');
    else g.allegati.forEach((a, i) => { if (!eTesto(a?.tipo) || !eUrl(a?.link)) p.push(`allegato ${i + 1} senza tipo o indirizzo`); });
  }
  return p;
}
