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
