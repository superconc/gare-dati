#!/usr/bin/env node
// Giro dei lettori. Uso:
//   node giro.mjs fidal                      legge e invia al database di TEST (serve LETTORE_DEV_PASSWORD)
//   node giro.mjs fidal --solo-lettura       legge e basta: salva le gare in rapporti/fidal-gare.json
//   opzioni: --mesi 12  --regioni LOMBARDIA,VENETO  --senza-nazionale
import { mkdir, writeFile } from 'node:fs/promises';
import { FONTE_NOME, leggiFidal } from './lettori/fidal.mjs';

const args = process.argv.slice(2);
const lettore = args[0];
const opzione = (nome) => {
  const i = args.indexOf(`--${nome}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const bandiera = (nome) => args.includes(`--${nome}`);

if (lettore !== 'fidal') {
  console.error('Lettori disponibili: fidal');
  process.exit(2);
}

const iniziato_il = new Date().toISOString();
const log = (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
const { gare, rapporto } = await leggiFidal({
  mesi: Number(opzione('mesi') ?? 12),
  regioni: opzione('regioni')?.split(','),
  nazionale: !bandiera('senza-nazionale'),
  log,
});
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
