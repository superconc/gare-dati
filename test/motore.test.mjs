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

test('stato del lettore: passa da ctx.stato e si salva solo dopo un invio riuscito', async () => {
  const { mkdtemp, readFile, writeFile, mkdir } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { giroCompleto, leggiStato, formattaStato } = await import('../lib/motore.mjs');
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
    assert.deepEqual(await leggiStato('constato'), {});
    // invio fallito: niente stato
    await giroCompleto(conStato, { scarica, log, invia: async () => { throw new Error('database giù'); } });
    assert.deepEqual(await leggiStato('constato'), {});
    // invio riuscito: stato salvato, con le chiavi in ordine
    await giroCompleto(conStato, { scarica, log, invia: async () => ({ inserite: 2 }) });
    assert.deepEqual(await leggiStato('constato'), { visti: { 1: '2027-06-01', 3: '2027-06-01' } });
    assert.equal(await readFile('rapporti/constato-stato.json', 'utf8'), formattaStato({ visti: { 3: '2027-06-01', 1: '2027-06-01' } }));
    // file rovinato: si riparte da zero, con un avviso
    await mkdir('rapporti', { recursive: true });
    await writeFile('rapporti/constato-stato.json', '{ rotto');
    const r = await giroCompleto(conStato, { scarica, log, invia: async () => ({}) });
    assert.ok(r.rapporto.avvisi.some((a) => a.fase === 'stato'));
    assert.deepEqual(await leggiStato('constato'), { visti: { 1: '2027-06-01', 3: '2027-06-01' } });
  } finally {
    process.chdir(prima);
  }
});
