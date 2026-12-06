#!/usr/bin/env node
// Giro dei lettori. Uso:
//   node giro.mjs fidal                      legge e invia al database di TEST (serve LETTORE_DEV_PASSWORD)
//   node giro.mjs fisky --solo-lettura       legge e basta: salva le gare in rapporti/fisky-gare.json
//   opzioni FIDAL: --mesi 12  --regioni LOMBARDIA,VENETO  --senza-nazionale  --senza-schede  --da rapporti/fidal-gare.json
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const lettore = args[0];
const opzione = (nome) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const bandiera = (nome) => args.includes(`--${nome}`);
const log = (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);

// Un lettore per fonte: il nome è quello della colonna «parser» della tabella dev_fonti.
const LETTORI = {
  fidal: async () => {
    const { FONTE_NOME, leggiFidal } = await import('./lettori/fidal.mjs');
    // --da <file>: riparte dalle gare già lette (rapporti/fidal-gare.json) invece di rileggere il calendario
    const letto = opzione('da')
      ? { gare: JSON.parse(await readFile(opzione('da'), 'utf8')).gare, rapporto: { pagine: 0, pagine_lette: 0, errori: [], da_file: opzione('da') } }
      : await leggiFidal({
        mesi: Number(opzione('mesi') ?? 12),
        regioni: opzione('regioni')?.split(','),
        nazionale: !bandiera('senza-nazionale'),
        log,
      });
    // poi la scheda di ogni gara non passata: distanze, organizzatore, sito, pagina d'iscrizione, allegati
    if (!bandiera('senza-schede')) {
      const { completaConSchede } = await import('./lettori/fidal-schede.mjs');
      const { scarica } = await import('./lib/http.mjs');
      const r = await completaConSchede(letto.gare, { log, scarica });
      Object.assign(letto.rapporto, r);
      letto.rapporto.pagine += r.schede;
      letto.rapporto.pagine_lette += r.schede_lette;
      log(`Schede: ${r.schede_lette}/${r.schede} lette, ${r.schede_errori.length} errori`);
    }
    return { FONTE_NOME, ...letto };
  },
  fisky: async () => {
    const { FONTE_NOME, leggiFisky } = await import('./lettori/fisky.mjs');
    return { FONTE_NOME, ...(await leggiFisky({ log })) };
  },
};

if (!LETTORI[lettore]) {
  console.error(`Lettori disponibili: ${Object.keys(LETTORI).join(', ')}`);
  process.exit(2);
}

const iniziato_il = new Date().toISOString();
const { FONTE_NOME, gare, rapporto } = await LETTORI[lettore]();
const esito = rapporto.errori.length === 0 ? 'ok' : rapporto.pagine_lette > 0 ? 'parziale' : 'errore';
log(`Lette ${rapporto.pagine_lette}/${rapporto.pagine} pagine, ${gare.length} gare tenute, ${rapporto.errori.length} errori`);

await mkdir('rapporti', { recursive: true });
const giro = { lettore, fonte_nome: FONTE_NOME, iniziato_il, esito, pagine_lette: rapporto.pagine_lette, rapporto };
const riepilogo = { ...giro, finito_il: new Date().toISOString(), gare_tenute: gare.length };

if (bandiera('solo-lettura')) {
  await writeFile(`rapporti/${lettore}-gare.json`, JSON.stringify({ gare, giro }, null, 2));
  log(`Solo lettura: gare salvate in rapporti/${lettore}-gare.json`);
} else if (esito === 'errore') {
  log('Nessuna pagina letta: niente da inviare');
} else {
  const { invia } = await import('./lib/database.mjs');
  riepilogo.database = await invia(gare, giro);
  log(`Database: ${JSON.stringify(riepilogo.database)}`);
}
// Breve rapporto nel repository: tiene attive le esecuzioni programmate (GitHub le sospende dopo 60 giorni senza commit).
await writeFile(`rapporti/${lettore}-ultimo-giro.json`, JSON.stringify(riepilogo, null, 2) + '\n');
if (esito === 'errore') process.exit(1);
