// Ogni lettore rispetta l'interfaccia comune e ha i suoi test: se no, «npm test» fallisce e il giro non parte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { caricaLettori } from '../lib/registro.mjs';
import { definisciLettore } from '../lib/lettore.mjs';
import { verificaGara } from '../lib/contratto.mjs';

test('tutti i lettori si caricano e hanno un file di test', async () => {
  const lettori = await caricaLettori();
  assert.ok(lettori.size >= 2);
  for (const nome of lettori.keys()) await access(new URL(`./${nome}.test.mjs`, import.meta.url));
});

test('il modello è un lettore valido e produce gare nel contratto', async () => {
  const { default: m, inGara } = await import('../lettori/_modello.mjs');
  assert.equal(m.nome, 'modello');
  assert.deepEqual(verificaGara(inGara({ data: '2027-05-01', nome: 'Gara di prova' }, 'https://esempio.it/'), { fonte: m.fonte }), []);
});

test('un lettore incompleto viene rifiutato', () => {
  assert.throws(() => definisciLettore({ nome: 'x', fonte: 'X', fonteNome: 'X', descrizione: 'x', pagine: () => [] }), /leggi/);
  assert.throws(() => definisciLettore({ nome: 'X', fonte: 'x', fonteNome: 'X', descrizione: 'x', pagine: () => [], leggi: () => [] }), /minuscole/);
  assert.throws(() => definisciLettore({ nome: 'x', fonte: 'X', fonteNome: 'X', descrizione: 'x', pagine: () => [], leggi: () => [], legi: 1 }), /sconosciuta/);
});

test('contratto: segnala campi sbagliati', () => {
  const g = { fonte: 'X', codice: '1', nome: 'A', data: '2027-02-30', dati: 'd', disciplina: 'nuoto', link: 'ftp://x', percorsi: [{ km: -1 }], comnue: 'Roma' };
  const p = verificaGara(g, { fonte: 'X' }).join(' | ');
  for (const atteso of ['data non valida', 'disciplina sconosciuta', 'link non è', 'km non valido', 'campo sconosciuto «comnue»']) assert.match(p, new RegExp(atteso));
});

test('contratto: nazione a due lettere maiuscole, e all\'estero niente provincia o regione', () => {
  const base = { fonte: 'X', codice: '1', nome: 'A', data: '2027-05-01', dati: 'd' };
  assert.deepEqual(verificaGara({ ...base, nazione: 'IT', provincia: 'BG', regione: 'Lombardia' }), []);
  assert.deepEqual(verificaGara({ ...base, nazione: 'CH', comune: 'Lugano' }), []);
  assert.deepEqual(verificaGara({ ...base, nazione: 'ZZ', comune: 'Belgrado' }), []);
  assert.match(verificaGara({ ...base, nazione: 'Spagna' }).join(), /nazione non valida/);
  assert.match(verificaGara({ ...base, nazione: 'ch' }).join(), /nazione non valida/);
  assert.match(verificaGara({ ...base, nazione: 'CH', provincia: 'CH', regione: 'Abruzzo' }).join(), /all'estero/);
});
