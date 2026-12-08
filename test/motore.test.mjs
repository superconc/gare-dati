// Il flusso comune, con un lettore finto e un download finto (nessuna rete).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { definisciLettore } from '../lib/lettore.mjs';
import { eseguiLettore } from '../lib/motore.mjs';

const gara = (codice, data = '2027-06-01') => ({ fonte: 'PROVA', codice, nome: `Gara ${codice}`, data, dati: 'nome, data' });
const lettore = definisciLettore({
  nome: 'prova', fonte: 'PROVA', fonteNome: 'Prova', descrizione: 'prova',
  pagine: () => ['https://a/1', 'https://a/2', 'https://a/rotta', { url: 'https://a/futura', facoltativa: true }],
  leggi: (html) => { if (html === 'guasta') throw new Error('formato cambiato'); return JSON.parse(html); },
  completa: async (gare, ctx) => {
    await ctx.leggiPagine(gare.map((g) => ({ url: `https://a/scheda/${g.codice}`, g })), (html, { g }) => { g.comune = html; ctx.conta('schede'); });
    return gare;
  },
});
const pagine = {
  'https://a/1': JSON.stringify([gara('1'), gara('2', '2027-13-01')]),
  'https://a/2': JSON.stringify([gara('1'), gara('3')]),
  'https://a/rotta': 'guasta',
  'https://a/scheda/1': 'Bormio',
};
const scarica = async (url) => { if (!(url in pagine)) throw new Error(`${url}: HTTP 404`); return pagine[url]; };

test('flusso completo: problemi raccolti, gare non valide scartate, esito parziale', async () => {
  const { gare, giro } = await eseguiLettore(lettore, { scarica });
  assert.deepEqual(gare.map((g) => g.codice), ['1', '3']);
  assert.equal(gare[0].comune, 'Bormio');
  assert.equal(giro.esito, 'parziale');
  assert.equal(giro.fonte_nome, 'Prova');
  const fasi = giro.rapporto.errori.map((e) => e.fase).sort();
  assert.deepEqual(fasi, ['completamento', 'completamento', 'contratto', 'lettura']);
  assert.ok(giro.rapporto.errori.every((e) => /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(e.quando)));
  assert.equal(giro.rapporto.avvisi.length, 1); // pagina facoltativa mancante
  assert.deepEqual(giro.rapporto.fasi.lettura, { pagine: 4, lette: 2, facoltative_mancanti: 1 });
  assert.equal(giro.rapporto.statistiche.schede, 1);
});

test('nessuna pagina letta → errore, senza eccezioni', async () => {
  const { gare, giro } = await eseguiLettore(lettore, { scarica: async () => { throw new Error('rete giù'); } });
  assert.equal(gare.length, 0);
  assert.equal(giro.esito, 'errore');
});

test('opzioni con tipo controllato', async () => {
  const l = definisciLettore({ nome: 'o', fonte: 'O', fonteNome: 'O', descrizione: 'o', opzioni: { mesi: { tipo: 'numero', predefinito: 12, descrizione: 'm' } },
    pagine: ({ opzioni }) => { assert.equal(opzioni.mesi, 2); return []; }, leggi: () => [] });
  await eseguiLettore(l, { opzioni: { mesi: '2' }, scarica });
  await assert.rejects(eseguiLettore(l, { opzioni: { mesi: 'due' }, scarica }), /numero/);
});

test('stato del lettore: passa da ctx.stato e si salva solo dopo un invio riuscito, uno per ambiente', async () => {
  const { mkdtemp, readFile, writeFile, mkdir } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { giroCompleto, leggiStato, formattaStato, fileStato } = await import('../lib/motore.mjs');
  const conStato = definisciLettore({
    nome: 'constato', fonte: 'PROVA', fonteNome: 'Prova', descrizione: 'prova',
    pagine: () => ['https://a/2'],
    leggi: (html) => JSON.parse(html),
    completa: (gare, ctx) => { ctx.stato.visti = { ...ctx.stato.visti }; for (const g of gare) ctx.stato.visti[g.codice] = g.data; return gare; },
  });
  const cartella = await mkdtemp(join(tmpdir(), 'gare-dati-'));
  const prima = process.cwd();
  process.chdir(cartella);
  try {
    const log = () => {};
    // solo lettura: niente stato
    await giroCompleto(conStato, { soloLettura: true, scarica, log });
    assert.deepEqual(await leggiStato('constato', 'dev'), {});
    // invio fallito: niente stato
    await giroCompleto(conStato, { scarica, log, invia: async () => { throw new Error('database giù'); } });
    assert.deepEqual(await leggiStato('constato', 'dev'), {});
    // invio riuscito: stato salvato nella cartella dell'ambiente, con le chiavi in ordine; l'altro ambiente non cambia
    await giroCompleto(conStato, { scarica, log, invia: async () => ({ inserite: 2 }) });
    assert.equal(fileStato('constato', 'dev'), 'rapporti/dev/constato-stato.json');
    assert.deepEqual(await leggiStato('constato', 'dev'), { visti: { 1: '2027-06-01', 3: '2027-06-01' } });
    assert.equal(await readFile('rapporti/dev/constato-stato.json', 'utf8'), formattaStato({ visti: { 3: '2027-06-01', 1: '2027-06-01' } }));
    assert.deepEqual(await leggiStato('constato', 'prod'), {});
    // stato illeggibile: avviso, si riparte da zero e al giro dopo è di nuovo valido
    await mkdir('rapporti/dev', { recursive: true });
    await writeFile('rapporti/dev/constato-stato.json', '{ rotto');
    const r = await giroCompleto(conStato, { scarica, log, invia: async () => ({}) });
    assert.ok(r.rapporto.avvisi.some((a) => a.fase === 'stato'));
    assert.deepEqual(await leggiStato('constato', 'dev'), { visti: { 1: '2027-06-01', 3: '2027-06-01' } });
  } finally {
    process.chdir(prima);
  }
});

test('due ambienti: una lettura per test e produzione, riuso solo se sicuro, altrimenti lettura propria', async () => {
  const { mkdtemp, readFile, writeFile, mkdir } = await import('node:fs/promises');
  const { existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { giroCompleto, leggiStato, fileLettura, ORE_RIUSO } = await import('../lib/motore.mjs');
  let scaricate = 0;
  const conta = async (url) => { scaricate++; return scarica(url); };
  // lo stato conta i giri: da uno stato vuoto vale 1, poi cresce di uno a ogni lettura
  const l = definisciLettore({
    nome: 'ambienti', fonte: 'PROVA', fonteNome: 'Prova', descrizione: 'prova',
    pagine: () => ['https://a/2'],
    leggi: (html) => JSON.parse(html),
    completa: (gare, ctx) => { ctx.stato.giri = (ctx.stato.giri ?? 0) + 1; return gare; },
  });
  const cartella = await mkdtemp(join(tmpdir(), 'gare-dati-'));
  const prima = process.cwd();
  process.chdir(cartella);
  try {
    const log = () => {};
    const ricevute = [];
    const invia = async (gare, giro, ambiente) => { ricevute.push({ ambiente, codici: gare.map((g) => g.codice), iniziato: giro.iniziato_il }); return { ambiente }; };
    const statoProd = async (giri) => { await mkdir('rapporti/prod', { recursive: true }); await writeFile('rapporti/prod/ambienti-stato.json', JSON.stringify({ giri })); };

    // solo lettura: la lettura c'è, il rapporto e lo stato no
    await giroCompleto(l, { soloLettura: true, scarica: conta, log, invia });
    assert.ok(existsSync(fileLettura('ambienti')));
    assert.ok(!existsSync('rapporti/dev/ambienti-ultimo-giro.json'));
    assert.equal(ricevute.length, 0);

    // test: legge, invia a dev, rapporto e stato in rapporti/dev
    const r1 = await giroCompleto(l, { ambiente: 'dev', scarica: conta, log, invia });
    assert.equal(r1.ambiente, 'dev');
    assert.equal(r1.lettura_riusata, false);
    assert.deepEqual(await leggiStato('ambienti', 'dev'), { giri: 1 });
    assert.equal(JSON.parse(await readFile('rapporti/dev/ambienti-ultimo-giro.json', 'utf8')).ambiente, 'dev');

    // produzione vuota: la lettura è partita da zero, quindi si riusa (nessuna pagina scaricata, stesse gare)
    let lette = scaricate;
    const r2 = await giroCompleto(l, { ambiente: 'prod', riusa: true, scarica: conta, log, invia });
    assert.equal(scaricate, lette);
    assert.equal(r2.lettura_riusata, true);
    assert.deepEqual(ricevute.map((x) => x.ambiente), ['dev', 'prod']);
    assert.deepEqual(ricevute[1].codici, ricevute[0].codici);
    assert.equal(ricevute[1].iniziato, ricevute[0].iniziato);
    assert.equal(JSON.parse(await readFile('rapporti/prod/ambienti-ultimo-giro.json', 'utf8')).ambiente, 'prod');
    assert.deepEqual(await leggiStato('ambienti', 'prod'), { giri: 1 });

    // stati uguali: il test legge col suo stato e la produzione riusa
    await giroCompleto(l, { ambiente: 'dev', condividi: ['prod'], scarica: conta, log, invia });
    lette = scaricate;
    assert.equal((await giroCompleto(l, { ambiente: 'prod', riusa: true, scarica: conta, log, invia })).lettura_riusata, true);
    assert.equal(scaricate, lette);
    assert.deepEqual(await leggiStato('ambienti', 'dev'), { giri: 2 });
    assert.deepEqual(await leggiStato('ambienti', 'prod'), { giri: 2 });

    // stati diversi (es. un invio fallito): il test legge senza stato, la produzione riusa, gli stati tornano uguali
    await statoProd(7);
    const r3 = await giroCompleto(l, { ambiente: 'dev', condividi: ['prod'], scarica: conta, log, invia });
    assert.ok(r3.rapporto.avvisi.some((a) => /lettura completa/.test(a.messaggio)));
    assert.equal((await giroCompleto(l, { ambiente: 'prod', riusa: true, scarica: conta, log, invia })).lettura_riusata, true);
    assert.deepEqual(await leggiStato('ambienti', 'dev'), { giri: 1 });
    assert.deepEqual(await leggiStato('ambienti', 'prod'), { giri: 1 });

    // lettura partita da uno stato diverso da quello della produzione: niente riuso, la produzione legge da sola
    await giroCompleto(l, { ambiente: 'dev', scarica: conta, log, invia }); // senza --condividi: dev a 2, prod resta 1
    await statoProd(5);
    lette = scaricate;
    const r4 = await giroCompleto(l, { ambiente: 'prod', riusa: true, scarica: conta, log, invia });
    assert.equal(r4.lettura_riusata, false);
    assert.ok(scaricate > lette);
    assert.ok(r4.rapporto.avvisi.some((a) => /stato diverso/.test(a.messaggio)));
    assert.deepEqual(await leggiStato('ambienti', 'prod'), { giri: 6 });

    // lettura troppo vecchia: la produzione legge da sola
    const vecchia = JSON.parse(await readFile(fileLettura('ambienti'), 'utf8'));
    vecchia.giro.iniziato_il = new Date(Date.now() - (ORE_RIUSO + 1) * 3_600_000).toISOString();
    await writeFile(fileLettura('ambienti'), JSON.stringify(vecchia));
    lette = scaricate;
    const r5 = await giroCompleto(l, { ambiente: 'prod', riusa: true, scarica: conta, log, invia });
    assert.equal(r5.lettura_riusata, false);
    assert.ok(scaricate > lette);
    assert.ok(r5.rapporto.avvisi.some((a) => /più vecchia/.test(a.messaggio)));

    // lettura assente: la produzione legge da sola
    const altro = definisciLettore({ nome: 'senzalettura', fonte: 'PROVA', fonteNome: 'Prova', descrizione: 'prova', pagine: () => ['https://a/2'], leggi: (html) => JSON.parse(html) });
    const r6 = await giroCompleto(altro, { ambiente: 'prod', riusa: true, scarica: conta, log, invia });
    assert.equal(r6.lettura_riusata, false);
    assert.ok(r6.rapporto.avvisi.some((a) => /file assente/.test(a.messaggio)));
    assert.equal(r6.esito, 'ok');

    // ambienti sbagliati: errori di programmazione
    await assert.rejects(giroCompleto(l, { ambiente: 'test', scarica: conta, log, invia }), /sconosciuto/);
    await assert.rejects(giroCompleto(l, { ambiente: 'dev', condividi: ['dev'], scarica: conta, log, invia }), /altro ambiente/);
  } finally {
    process.chdir(prima);
  }
});

test('ambienti del database: nomi coerenti tra test e produzione', async () => {
  const { AMBIENTI, ambiente } = await import('../lib/database.mjs');
  assert.deepEqual(Object.keys(AMBIENTI), ['dev', 'prod']);
  for (const [sigla, a] of Object.entries(AMBIENTI)) {
    assert.equal(a.funzione, `${sigla}_lettori_importa`);
    assert.equal(a.utente, `lettore_${sigla}`);
    assert.equal(a.secret, `LETTORE_${sigla.toUpperCase()}_PASSWORD`);
  }
  assert.equal(AMBIENTI.dev.environment, 'test');
  assert.equal(AMBIENTI.prod.environment, 'produzione');
  assert.throws(() => ambiente('test'), /sconosciuto/);
  // senza password non si collega nemmeno, e dice quale secret manca e in quale environment
  const { invia } = await import('../lib/database.mjs');
  const salvata = process.env.LETTORE_PROD_PASSWORD;
  delete process.env.LETTORE_PROD_PASSWORD;
  try {
    await assert.rejects(invia([], {}, 'prod'), /Manca LETTORE_PROD_PASSWORD .*«produzione»/);
  } finally {
    if (salvata !== undefined) process.env.LETTORE_PROD_PASSWORD = salvata;
  }
});
