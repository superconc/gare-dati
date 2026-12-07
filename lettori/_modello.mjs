// MODELLO per un nuovo lettore (i file che iniziano con «_» sono ignorati dal registro).
// 1. Copiare in lettori/<nome>.mjs (nome = colonna dev_fonti.parser) e compilare le parti segnate «DA FARE».
// 2. Test in test/<nome>.test.mjs con un estratto ridotto della pagina (obbligatorio: lo controlla test/registro.test.mjs).
// 3. Provare con: node giro.mjs <nome> --solo-lettura
// 4. Scheda tecnica della fonte in dev_fonti nel database del sito (sigla, parser, metodo, pagine, ...).
// Non serve altro: il registro trova il lettore da solo, «giro.mjs tutti» lo esegue, il motore pensa al resto.
import { definisciLettore } from '../lib/lettore.mjs';
import { nomeLeggibile, slug, testo } from '../lib/testo.mjs';

export const FONTE = 'SIGLA'; // DA FARE: sigla in dev_fonti

/** DA FARE: HTML della pagina → righe grezze. Esportata per i test. */
export function leggiPagina(html) {
  return [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, tr]) => ({ data: null, nome: testo(tr) }));
}

/** DA FARE: riga grezza → gara nel formato del contratto (lib/contratto.mjs). Esportata per i test. */
export function inGara(r, link) {
  const s = slug(r.nome);
  return {
    fonte: FONTE,
    codice: `${r.data?.slice(0, 4)}-${s}`, // stabile nel tempo: serve a riconoscere la gara al giro dopo
    link,
    slug: s,
    nome: nomeLeggibile(r.nome),
    data: r.data, // AAAA-MM-GG
    disciplina: null, // strada, trail, sky, vertical, tower, cross oppure null
    comune: null,
    provincia: null, // sigla (BG); solo in Italia
    nazione: 'IT', // sigla del paese (CH, ES…; ZZ = estero senza paese); all'estero provincia e regione restano null
    percorsi: [], // [{ km, dislivello, nome }]
    dati: 'nome, data', // quali dati dà questa fonte (si vede nell'admin)
  };
}

export default definisciLettore({
  nome: 'modello', // DA FARE: uguale al nome del file
  fonte: FONTE,
  fonteNome: 'Nome della fonte', // DA FARE: uguale a dev_fonti.nome
  descrizione: 'Cosa legge, in una riga',
  pagine: ({ oggi }) => [`https://www.esempio.it/calendario-${oggi.getUTCFullYear()}`],
  leggi: (html, pagina, ctx) => leggiPagina(html).map((r) => inGara(r, pagina.url)),
});
