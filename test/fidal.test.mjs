import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanze, inGara, leggiPagina, mesiDaLeggere } from '../lettori/fidal.mjs';
import { nomeLeggibile, slug } from '../lib/testo.mjs';

// Estratto ridotto della tabella del calendario FIDAL (struttura del 5/12/2026).
const PAGINA = `<div class="table_btm"><table width="100%" class="table"><thead class="head"><th></th><th>Data</th><th>Livello</th><th>Denominazione</th><th>Tipologia</th><th>Localit&agrave;</th></thead><tbody>
<tr><td><i class="fa fa-circle" style="color:green;"></i></td><td><b style="color:black;" title="Domenica">06/12</b></td><td><abbr title="REGIONALE OPEN">R</abbr></td><td style="text-align: left;"><a href="https://www.fidal.it/calendario/XIX-MEMORIAL/REG45249">XIX MEMORIAL MARIO MOSCA - XXII CROSS DI GUSSAGO</a><br><font style="font-style: italic;"></font></td><td style="text-align: left;">CROSS</td><td style="text-align: left;">Gussago (BS)</td></tr>
<tr><td><i></i></td><td><b title="Domenica">20/12</b></td><td><abbr title="REGIONALE OPEN">R</abbr></td><td><a href="https://www.fidal.it/calendario/HAMMER/REG45468">HAMMER-RY CHRISTMAS</a><br><font style="font-style: italic;"></font></td><td>PISTA</td><td>Busto Arsizio (VA)</td></tr>
<tr><td><i></i></td><td><b title="Domenica">13/12</b></td><td><abbr title="NAZIONALE">N</abbr></td><td><a href="http://www.fidal.it/calendario/MEZZA/COD1">MEZZA MARATONA DI NATALE - ANNULLATA</a><br><font style="font-style: italic;">CIRCUITO DI PROVA - 3^ PROVA</font></td><td>ULTRAMARATONA</td><td>Roma RM</td></tr>
<tr><td><i></i></td><td><b title="Domenica">14/12</b></td><td><abbr title="NAZIONALE">N</abbr></td><td><a href="https://www.fidal.it/calendario/X/COD2">GARA SENZA TIPO</a><br><font></font></td><td></td><td>Parigi (FRA)</td></tr>
</tbody></table></div>`;

test('legge le righe della tabella', () => {
  const { righe, tabella } = leggiPagina(PAGINA, { anno: 2026, mese: 12, regione: 'LOMBARDIA' });
  assert.equal(tabella, true);
  assert.equal(righe.length, 4);
  assert.deepEqual(righe[0], {
    codice: 'REG45249', link: 'https://www.fidal.it/calendario/XIX-MEMORIAL/REG45249',
    nomeFidal: 'XIX MEMORIAL MARIO MOSCA - XXII CROSS DI GUSSAGO', data: '2026-12-06', livello: 'REGIONALE OPEN',
    tipologia: 'CROSS', comune: 'Gussago', provincia: 'BS', regioneFidal: 'LOMBARDIA', circuito: null,
  });
  assert.equal(righe[2].link, 'https://www.fidal.it/calendario/MEZZA/COD1'); // http → https
});

test('tiene, classifica e scarta le tipologie come deciso', () => {
  const [cross, pista, ultra, vuota] = leggiPagina(PAGINA, { anno: 2026, mese: 12, regione: 'LOMBARDIA' }).righe.map(inGara);
  assert.equal(cross.disciplina, 'cross');
  assert.equal(cross.regione, 'Lombardia');
  assert.equal(cross.slug, 'memorial-mario-mosca-cross-di-gussago');
  assert.equal(pista, null);
  assert.equal(ultra.disciplina, 'strada');
  assert.equal(ultra.annullata, true);
  assert.equal(ultra.regione, 'Lazio'); // dalla provincia, anche se la pagina era della Lombardia
  assert.equal(ultra.circuito, 'Circuito di Prova - 3^ Prova');
  assert.deepEqual(ultra.percorsi, []);
  assert.equal(vuota.disciplina, null); // tipologia vuota: tenuta, da classificare in /admin/
  assert.equal(vuota.provincia, null); // località estera: nessuna provincia
});

test('distanze nella riga in corsivo del calendario nazionale', () => {
  assert.deepEqual(distanze('21.0975km'), [{ km: 21.098, nome: 'Mezza maratona' }]);
  assert.deepEqual(distanze('10.5km - 21.0975km'), [{ km: 10.5, nome: null }, { km: 21.098, nome: 'Mezza maratona' }]);
  assert.equal(distanze('G.P. GIOVANILE DI CROSS - 9^ PROVA'), null);
  assert.equal(distanze(null), null);
});

test('pagina senza tabella', () => {
  assert.deepEqual(leggiPagina('<html></html>', { anno: 2027, mese: 1 }), { righe: [], tabella: false });
});

test('mesi da leggere a cavallo d’anno', () => {
  assert.deepEqual(mesiDaLeggere(3, new Date('2026-11-15T00:00:00Z')), [
    { anno: 2026, mese: 11 }, { anno: 2026, mese: 12 }, { anno: 2027, mese: 1 },
  ]);
});

test('nomi leggibili e indirizzi stabili', () => {
  assert.equal(nomeLeggibile('3° CROSS DI NATALE - GARA REGIONALE'), '3° Cross di Natale - Gara Regionale');
  assert.equal(nomeLeggibile('Bergamo21 Half Marathon'), 'Bergamo21 Half Marathon');
  assert.equal(nomeLeggibile('Scerne Di Pineto', { sempre: true }), 'Scerne di Pineto');
  assert.equal(nomeLeggibile('BOLZANO/BOZEN', { sempre: true }), 'Bolzano/Bozen');
  assert.equal(slug('STRAMILANO 2027'), 'stramilano');
  assert.equal(slug('45° TROFEO MONGA'), 'trofeo-monga');
});
