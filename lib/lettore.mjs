// «Interfaccia» dei lettori: ogni file lettori/<nome>.mjs esporta come default il risultato di definisciLettore({...}).
// Il lettore dice SOLO cosa leggere e come trasformare una pagina in gare; tutto il resto lo fa il motore (lib/motore.mjs).
//
//   nome        nome del parser, uguale al file e alla colonna dev_fonti.parser (minuscolo)
//   fonte       sigla della fonte (dev_fonti.sigla, maiuscolo), finisce in ogni gara come «fonte»
//   fonteNome   nome della fonte in dev_fonti.nome
//   descrizione una riga: cosa legge
//   pagine(ctx)             → elenco di pagine { url, facoltativa?, ...dati del lettore } (o semplici indirizzi)
//   leggi(html, pagina, ctx) → gare della pagina, nella forma del contratto (lib/contratto.mjs)
//   unisci(gare, ctx)       facoltativo: toglie i doppioni (predefinito: una gara per codice, vince la prima)
//   completa(gare, ctx)     facoltativo: seconda passata, per esempio la scheda di ogni gara (ctx.leggiPagine)
//                           ctx.stato: oggetto che il lettore ritrova al giro dopo (lo salva il motore, solo codici e date)
//   opzioni                 facoltativo: { nome: { tipo: 'numero'|'elenco'|'testo'|'bandiera', predefinito, descrizione } }
//   attivo                  facoltativo, predefinito true: false = escluso da «giro.mjs tutti»

const MARCA = Symbol.for('gare-dati.lettore');
const TIPI = new Set(['numero', 'elenco', 'testo', 'bandiera']);
const RISERVATE = new Set(['solo-lettura', 'da', 'senza-completamento', 'riusa-lettura', 'ambiente', 'condividi']);

export function definisciLettore(spec) {
  const errori = [];
  const testo = (k) => { if (typeof spec?.[k] !== 'string' || !spec[k].trim()) errori.push(`manca «${k}»`); };
  ['nome', 'fonte', 'fonteNome', 'descrizione'].forEach(testo);
  if (spec?.nome && !/^[a-z][a-z0-9-]*$/.test(spec.nome)) errori.push('«nome» solo minuscole, cifre e trattini');
  if (spec?.fonte && !/^[A-Z][A-Z0-9-]*$/.test(spec.fonte)) errori.push('«fonte» è una sigla maiuscola');
  for (const k of ['pagine', 'leggi']) if (typeof spec?.[k] !== 'function') errori.push(`manca la funzione «${k}»`);
  for (const k of ['unisci', 'completa']) if (spec?.[k] !== undefined && typeof spec[k] !== 'function') errori.push(`«${k}» deve essere una funzione`);
  for (const [k, o] of Object.entries(spec?.opzioni ?? {})) {
    if (RISERVATE.has(k)) errori.push(`opzione «${k}» riservata al motore`);
    if (!TIPI.has(o?.tipo)) errori.push(`opzione «${k}»: tipo non valido`);
    if (!o?.descrizione) errori.push(`opzione «${k}»: manca la descrizione`);
  }
  const ammesse = new Set(['nome', 'fonte', 'fonteNome', 'descrizione', 'pagine', 'leggi', 'unisci', 'completa', 'opzioni', 'attivo']);
  for (const k of Object.keys(spec ?? {})) if (!ammesse.has(k)) errori.push(`proprietà sconosciuta «${k}»`);
  if (errori.length) throw new Error(`Lettore «${spec?.nome ?? '?'}» non valido: ${errori.join('; ')}`);
  return Object.freeze({ opzioni: {}, attivo: true, ...spec, [MARCA]: true });
}

export const eLettore = (x) => Boolean(x?.[MARCA]);
