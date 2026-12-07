import { test } from 'node:test';
import assert from 'node:assert/strict';
import { date, eVertical, inGare, leggiPagina, luogo, nomeSpecialita } from '../lettori/fisky.mjs';

const riga = (data, nome, href, spec, loc, circ, km, dplus) =>
  `<tr><td><small>${data}</small></td><td>${href ? `<a href="${href}">` : ''}<small><strong>${nome}</strong></small>${href ? '</a>' : ''}</td>` +
  `<td><small><strong>${spec}</strong></small></td><td><small>${loc}</small></td><td>${circ}</td>` +
  `<td>&nbsp;<small><strong>Km&nbsp; &nbsp;${km}</strong></small></td><td><small><strong>D +&nbsp; ${dplus}</strong></small></td></tr>`;

const PAGINA = `<table><tbody>
${riga('10/04/2027', 'Elba Trail', 'http://www.elbatrail.it', 'Sky Ultra', 'Marciana Marina (LI)', 'CRAZY Skyrunning Italy Cup', '58', '3.220')}
${riga('10/04/2027', 'Elba Trail', 'http://www.elbatrail.it', 'Skyrace', 'Marciana Marina (LI)', '&nbsp;', '27', '1.660')}
${riga('21/03/2027', 'Sky del Canto', 'https://www.skydelcanto.it/', 'Skyrace', 'Carvico (BG)', '', '21,8', '1.280')}
${riga('21/03/2027', 'Sky del Canto  13K', 'https://www.skydelcanto.it/', 'SkyRun', 'Carvico (BG)', 'Coppa Italia YOUTH A e B  by MICO', '12,5', '700')}
${riga('19/02/2027', 'Tarvisio Winter Trail', 'https://t.it/', 'SkySnow Vertical', 'Tarvisio - Monte Lussari', '', '3,6', '970')}
${riga('6-8/05/2027', 'Domousa Teknik', '', 'Vertical-Sky-SkyUltra', 'Azpeitia - Spagna', 'Skyrunning European Championships', '', '')}
</tbody></table>`;

test('date semplici e su più giorni', () => {
  assert.deepEqual(date('17/01/2027'), { inizio: '2027-01-17', fine: null });
  assert.deepEqual(date('6-8/05/2027'), { inizio: '2027-05-06', fine: '2027-05-08' });
  assert.equal(date('maggio 2027'), null);
});

test('luoghi', () => {
  assert.deepEqual(luogo('Carvico (BG)'), { comune: 'Carvico', provincia: 'BG', localita: null, nazione: 'IT' });
  assert.deepEqual(luogo('Badia Moscheta (Firenzuola)'), { comune: 'Firenzuola', provincia: null, localita: 'Badia Moscheta', nazione: 'IT' });
  assert.deepEqual(luogo('Tarvisio - Fusine'), { comune: 'Tarvisio', provincia: null, localita: 'Fusine', nazione: 'IT' });
  // paese (7/12/2026): scritto per esteso → sigla
  assert.deepEqual(luogo('Azpeitia - Spagna'), { comune: 'Azpeitia', provincia: null, localita: null, nazione: 'ES' });
  assert.deepEqual(luogo('CROAZIA'), { comune: null, provincia: null, localita: null, nazione: 'HR' });
  assert.deepEqual(luogo('Chamonix (Francia)'), { comune: 'Chamonix', provincia: null, localita: null, nazione: 'FR' });
  assert.deepEqual(luogo('Zermatt - Svizzera'), { comune: 'Zermatt', provincia: null, localita: null, nazione: 'CH' });
});

test('specialità e vertical', () => {
  assert.equal(nomeSpecialita('Sky Ultra'), 'SkyUltra');
  assert.equal(nomeSpecialita('Skyrace'), 'SkyRace');
  assert.ok(eVertical('Vertical') && eVertical('Doppio Vertical') && eVertical('SkySnow Vertical'));
  assert.ok(!eVertical('Vertical-Sky-SkyUltra') && !eVertical('SkySnow Classic') && !eVertical('SkyRun'));
});

test('righe della stessa gara → una gara con più percorsi', () => {
  const righe = leggiPagina(PAGINA);
  assert.equal(righe.length, 6);
  const gare = inGare(righe, 'https://www.skyrunningitalia.it/pages/Calendario-gare-2027');
  assert.equal(gare.length, 4);
  const elba = gare.find((g) => g.slug === 'elba-trail');
  assert.equal(elba.codice, '2027-elba-trail');
  assert.equal(elba.disciplina, 'sky');
  assert.equal(elba.sito_ufficiale, 'http://www.elbatrail.it');
  assert.equal(elba.regione, 'Toscana');
  assert.equal(elba.nazione, 'IT');
  assert.deepEqual(elba.percorsi.map((p) => [p.nome, p.km, p.dislivello]), [['SkyUltra', 58, 3220], ['SkyRace', 27, 1660]]);
  const canto = gare.find((g) => g.slug === 'sky-del-canto');
  assert.equal(canto.nome, 'Sky del Canto');
  assert.equal(canto.circuito, null); // il circuito giovanile non vale per tutta la gara
  assert.equal(canto.percorsi[1].nome, 'SkyRun giovani');
  assert.match(canto.percorsi[1].requisiti, /giovanile/);
  assert.equal(gare.find((g) => g.slug === 'tarvisio-winter-trail').disciplina, 'vertical');
  const domousa = gare.find((g) => g.slug === 'domousa-teknik');
  assert.equal(domousa.data_fine, '2027-05-08');
  assert.equal(domousa.sito_ufficiale, null);
  assert.deepEqual(domousa.percorsi, []);
  assert.equal(domousa.nazione, 'ES'); // gara all'estero: in calendario con la dicitura «Estero» (7/12/2026)
  assert.equal(domousa.regione, null);
});
