#!/usr/bin/env node
// Giro dei lettori: un solo comando, un solo flusso (lib/motore.mjs) per tutte le fonti.
//   node giro.mjs elenco                        lettori disponibili, con le loro opzioni
//   node giro.mjs tutti                         tutti i lettori attivi, uno dopo l'altro (quello del giro settimanale)
//   node giro.mjs fidal fisky                   solo quelli indicati
// Opzioni comuni: --solo-lettura (non scrive nel database: salva rapporti/<nome>-gare.json)
//                 --senza-completamento (salta la seconda passata, es. le schede FIDAL)
//                 --da <file> (un solo lettore: riparte dalle gare di un giro precedente)
// Opzioni del lettore (con un solo lettore): vedi «node giro.mjs elenco», es. --mesi 1 --regioni LOMBARDIA
import { caricaLettori } from './lib/registro.mjs';
import { giroCompleto } from './lib/motore.mjs';

const log = (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
const esci = (m) => { console.error(m); process.exit(2); };

const lettori = await caricaLettori();
const nomi = [];
const date = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) { nomi.push(a); continue; }
  const k = a.slice(2);
  date[k] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
}

if (!nomi.length || nomi[0] === 'elenco') {
  for (const l of lettori.values()) {
    console.log(`${l.nome.padEnd(10)} ${l.fonte.padEnd(8)} ${l.attivo ? '' : '(non attivo) '}${l.descrizione}`);
    for (const [k, o] of Object.entries(l.opzioni)) console.log(`${' '.repeat(12)}--${k}${o.tipo === 'bandiera' ? '' : ` <${o.tipo}>`}  ${o.descrizione}`);
  }
  process.exit(nomi.length ? 0 : 2);
}

const scelti = nomi[0] === 'tutti' ? [...lettori.values()].filter((l) => l.attivo) : nomi.map((n) => lettori.get(n) ?? esci(`Lettore sconosciuto «${n}». Disponibili: ${[...lettori.keys()].join(', ')}`));
const { 'solo-lettura': soloLettura = false, 'senza-completamento': senzaCompletamento = false, da, ...proprie } = date;
if (Object.keys(proprie).length || da) {
  if (scelti.length !== 1) esci('Le opzioni di un lettore (e --da) valgono con un solo lettore alla volta');
  const ammesse = Object.keys(scelti[0].opzioni);
  for (const k of Object.keys(proprie)) if (!ammesse.includes(k)) esci(`Opzione --${k} sconosciuta per «${scelti[0].nome}» (ammesse: ${ammesse.map((x) => `--${x}`).join(' ') || 'nessuna'})`);
}

// un lettore alla volta; se uno va in errore gli altri partono lo stesso
const esiti = [];
for (const l of scelti) {
  log(`── ${l.nome} (${l.fonte}) ──`);
  const r = await giroCompleto(l, { soloLettura, senzaCompletamento, da, opzioni: proprie, log });
  esiti.push(r);
  log(`${l.nome}: ${r.esito.toUpperCase()} · ${r.pagine_lette}/${r.rapporto.pagine} pagine · ${r.rapporto.gare_valide} gare valide · ${r.rapporto.errori.length} problemi`);
}
console.log('\nRiepilogo');
for (const r of esiti) console.log(`  ${r.esito === 'errore' ? 'KO' : 'OK'}  ${r.lettore.padEnd(10)} ${r.esito.padEnd(9)} ${r.rapporto.gare_valide} gare, ${r.rapporto.errori.length} problemi`);
if (esiti.some((r) => r.esito === 'errore')) process.exit(1);
