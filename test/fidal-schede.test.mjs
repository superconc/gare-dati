import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leggiScheda, piattaforma, tipoAllegato } from '../lettori/parti/fidal-schede.mjs';

// Estratti ridotti di schede vere (senza contatti: la parte «Organizzazione/Responsabile» non viene letta)
const riga = (e, v) => `<tr><td><b>${e}</b></td><td>${v}</td><tr>`;
const scheda = (titolo, corsivo, righe) =>
  `<h1>${titolo}</h1>${corsivo ? `<label style="font-style: italic;">${corsivo}</label>` : ''}<table class="table"><tbody>${righe.join('')}</tbody></table>
   ${riga('Organizzazione', '<a href="https://www.fidal.it/societa//XX000">XX000 RESPONSABILE Nome Cognome Tel.: 000</a>')}<p>Condividi con</p>`;

test('scheda nazionale: distanza, organizzatore, sito', () => {
  const s = leggiScheda(scheda('XVI^ Mezza Maratona di Prova', '21.0975km', [
    riga('Data svolgimento', '12/09/2027'),
    riga('Organizzatore', '<a href="https://www.fidal.it/societa/ASD-PROVA/FC000">ASD PROVA</a>'),
    riga('Email', 'nascosta@esempio.it'),
    riga('Sito web', '<a href="http://www.maratonaprova.it">http://www.maratonaprova.it</a>'),
  ]));
  assert.deepEqual(s.km, [21.098]);
  assert.equal(s.organizzatore, 'ASD PROVA');
  assert.equal(s.sito_ufficiale, 'http://www.maratonaprova.it/');
  assert.equal(s.iscrizioni_link, null);
  assert.ok(!JSON.stringify(s).includes('nascosta'), 'le email non si salvano');
  assert.ok(!JSON.stringify(s).includes('Cognome'), 'i nomi dei responsabili non si salvano');
});

test('scheda regionale: allegati e piattaforma d\'iscrizione', () => {
  const s = leggiScheda(scheda('9^ Tour di Prova', 'Valida CORRIMASTER', [
    riga('Sito web', 'www.endu.net/it/events/tour-di-prova'),
    riga('Informazioni', '<a href="https://calendario.fidal.it/files/Tour volantino2.pdf">files/Tour volantino2.pdf</a>'),
    riga('Allegati', '<a href="https://calendario.fidal.it/files/Tour regolamento2.pdf">files/Tour regolamento2.pdf</a><br>'),
  ]), '9^ Tour di Prova');
  assert.deepEqual(s.km, []);
  assert.equal(s.sito_ufficiale, null);
  assert.equal(s.iscrizioni_link, 'http://www.endu.net/it/events/tour-di-prova');
  assert.equal(s.iscrizioni_piattaforma, 'Endu');
  assert.deepEqual(s.allegati.map((a) => a.tipo), ['Volantino', 'Regolamento']);
  assert.equal(s.allegati[0].link, 'https://calendario.fidal.it/files/Tour%20volantino2.pdf');
});

test('piattaforme e allegati', () => {
  assert.equal(piattaforma('https://www.wedosport.net/iscrizione.cfm?id=1'), 'WeDoSport');
  assert.equal(piattaforma('https://www.miagara.it/iscrizioni'), "pagina d'iscrizione");
  assert.equal(piattaforma('https://www.miagara.it/'), null);
  assert.equal(tipoAllegato('https://calendario.fidal.it/files/Locandina%202027.pdf'), 'Volantino');
  assert.equal(tipoAllegato('https://calendario.fidal.it/files/12%2008%20Regolamento.pdf'), 'Regolamento');
});

test('quali schede leggere: nuove, data cambiata, vicine, a turno, scadute', async () => {
  const { motivoScheda, turno, turnoDellaSettimana, TURNI } = await import('../lettori/parti/fidal-schede.mjs');
  const oggi = new Date('2026-12-07T02:07:00Z');
  const lontana = (codice) => ({ codice, data: '2027-06-01' });
  const letta = (data, quando = '2026-11-30') => ({ data, letta: quando, presi: [] });
  assert.equal(motivoScheda(lontana('COD1'), undefined, { oggi }), 'nuova');
  assert.equal(motivoScheda(lontana('COD1'), letta('2027-05-30'), { oggi }), 'data cambiata');
  assert.equal(motivoScheda({ codice: 'COD1', data: '2027-01-21' }, letta('2027-01-21'), { oggi }), 'vicina'); // oggi + 45 giorni
  assert.equal(motivoScheda(lontana('COD1'), letta('2027-06-01'), { oggi, tutte: true }), 'tutte');
  // tra le gare lontane già lette, ogni settimana tocca a un quarto
  const codici = Array.from({ length: 400 }, (_, i) => `REG${45000 + i}`);
  const oggiTocca = codici.filter((c) => motivoScheda(lontana(c), letta('2027-06-01'), { oggi }) === 'turno');
  assert.ok(oggiTocca.length > 80 && oggiTocca.length < 120, `${oggiTocca.length} su 400`);
  assert.ok(oggiTocca.every((c) => turno(c) === turnoDellaSettimana(oggi)));
  // in 4 settimane consecutive ogni gara ha il suo turno una volta
  const settimane = [0, 7, 14, 21].map((g) => turnoDellaSettimana(new Date(oggi.getTime() + g * 86_400_000)));
  assert.deepEqual([...settimane].sort(), [...Array(TURNI).keys()]);
  // fuori turno: si salta, a meno che l'ultima lettura abbia più di 35 giorni
  const fuori = codici.find((c) => turno(c) !== turnoDellaSettimana(oggi));
  assert.equal(motivoScheda(lontana(fuori), letta('2027-06-01'), { oggi }), null);
  assert.equal(motivoScheda(lontana(fuori), letta('2027-06-01', '2026-11-01'), { oggi }), 'scaduta');
});

test('completamento con lo stato: legge solo le schede scelte e lo aggiorna', async () => {
  const { completaConSchede, turno, turnoDellaSettimana } = await import('../lettori/parti/fidal-schede.mjs');
  const oggi = new Date('2026-12-07T02:07:00Z');
  const codici = Array.from({ length: 20 }, (_, i) => `COD${16000 + i}`);
  const fuori = codici.find((c) => turno(c) !== turnoDellaSettimana(oggi));
  const gara = (codice, data) => ({ fonte: 'FIDAL', codice, data, nome: 'Gara', link: `https://www.fidal.it/calendario/x/${codice}`, percorsi: [], dati: 'nome, data, luogo' });
  const gare = [gara('COD1', '2027-06-01'), gara(fuori, '2027-06-01'), gara('COD3', '2026-12-20'), gara('COD4', '2026-12-01')];
  const stato = { schede: {
    [fuori]: { data: '2027-06-01', letta: '2026-11-30', presi: ['organizzatore', 'allegati'] },
    COD3: { data: '2026-12-20', letta: '2026-11-30', presi: [] },
    COD9: { data: '2026-11-15', letta: '2026-11-09', presi: ['sito'] }, // gara passata: si toglie
  } };
  const lette = [];
  const statistiche = {};
  const ctx = {
    oggi, stato, opzioni: { schede: 'turno' },
    conta: (n, k) => { (statistiche[n] ??= {})[k] = (statistiche[n][k] ?? 0) + 1; },
    leggiPagine: async (pagine, usa) => {
      for (const p of pagine) {
        lette.push(p.gara.codice);
        await usa(scheda('Gara', '', [riga('Organizzatore', '<a href="#">ASD PROVA</a>')]), p);
      }
    },
  };
  await completaConSchede(gare, ctx);
  assert.deepEqual(lette, ['COD1', 'COD3']); // nuova e vicina; quella fuori turno e quella passata no
  assert.deepEqual(statistiche.schede, { nuova: 1, saltate: 1, vicina: 1 });
  assert.deepEqual(Object.keys(stato.schede).sort(), ['COD1', 'COD3', fuori].sort());
  assert.deepEqual(stato.schede.COD1, { data: '2027-06-01', letta: '2026-12-07', presi: ['organizzatore'] });
  assert.equal(gare[0].organizzatore, 'ASD PROVA');
  assert.match(gare[0].dati, /dalla scheda FIDAL \(letta il 7\/12\/2026\): organizzatore$/);
  // gara saltata: nessun campo nuovo (il database tiene quelli importati), ma «dati» resta coerente con l'ultima lettura
  assert.equal(gare[1].organizzatore, undefined);
  assert.match(gare[1].dati, /dalla scheda FIDAL \(letta il 30\/11\/2026\): organizzatore, allegati$/);
});
