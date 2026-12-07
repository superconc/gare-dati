import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verificaGara } from '../lib/contratto.mjs';
import { applicaNazione, date, disciplina, eSocieta, inGara, leggiPagina, leggiScheda, luogo, motivoScarto, nomePulito, percorso } from '../lettori/wedosport.mjs';

// Riquadro della pagina «Iscrizioni aperte», ridotto alle parti che il lettore usa (struttura del 7/12/2026).
const riquadro = ({ codice, nome, data, luogo: l, sport, stato = 'Chiusura iscrizioni: Giovedì, 10 Dicembre 2026 alle 23:59', circuiti = [], percorsi = [] }) => `
<div class="row riga_volantino row_eq_height">
  <div class="col-md-3 nascondi centro-verticale"><a href="https://www.wedosport.net/${codice}"><img src="/../../documenti/1.jpg" alt="${nome}"></a></div>
  <div class="pannello-metro-header centro-verticale fg-white"><b style="font-size:1em">${nome} </b></div>
  <span class="volantino-iscrizioni-data text-left">
    <h3 style="margin:0; font-weight:bold; font-size:13px"> ${data}</h3>
    <h4 style="margin:0"><span><b><a href="https://www.google.it/maps/place/${l}" target="_blank">${l}</a></b></span></h4>
    <h5 style="margin:0; font-weight:bold; font-size:14px">${sport}</h5>
    <span class="badge bg-orange status_iscrizioni_volantino" style="font-size:.8em">${stato}</span>
  </span>
  ${circuiti.map((c, i) => `<div><span class="badge bg-darkblue"><a href="https://www.wedosport.net/vedi_circuito.cfm?circuito=${830 + i}" target="_blank" title="Visualizza tutte le gare del circuito "> ${c} </a></span></div>`).join('')}
  <div style="margin-bottom:5px;">
    ${percorsi.map((p) => `<p style="font-size:14px; margin-bottom:0" class="volantino-iscr-gare"> &#9679 ${p} </p>`).join('\n')}
    <p style="font-size:14px" class="volantino-iscr-gare"><a href="lista_iscritti.cfm?code=${codice}">Guarda l'elenco iscritti</a></p>
  </div>
</div>`;

const PAGINA = `<h1 style="font-size:16px; margin:0">Iscrizioni aperte</h1>
${riquadro({ codice: '11-trail-del-pescatore-2026', nome: '11° Trail del Pescatore', data: 'Domenica, 20 Dicembre 2026', luogo: 'Fossano (CN)', sport: 'Trail Running',
    percorsi: ['TDP CLASSIC TRAIL  21.00 KM, 350m D+/D- ', 'TDP FAMILY TRAIL non competitiva  10.00 KM ', 'Dog Trail  21.00 KM, 350m D+/D- '] })}
${riquadro({ codice: 'trail-delle-miniere-2027', nome: 'Trail delle Miniere', data: 'dal 06 al 07 Febbraio 2027', luogo: 'Monteponi Iglesias (SU)', sport: 'Trail Running',
    circuiti: ['ITRA National League Italy', 'UISP BRESCIA TRAIL SERIES'], percorsi: ['VILLA DI CHIESA TRAIL  30.00 KM, 1100m D+/D- ', 'Singolo  12.00 KM, 550m D+/D- ', 'Coppia  12.00 KM, 550m D+/D- '] })}
${riquadro({ codice: 'skialp-pink-circuit-chamois-2027', nome: 'Skialp Pink Circuit - Chamois', data: 'Mercoledì, 03 Marzo 2027', luogo: 'Chamois (AO)', sport: 'Sci Alpinismo', percorsi: ['Vertical  4.20 KM, 650m D+ '] })}
${riquadro({ codice: 'corsa-degli-elfi-2026', nome: 'Corsa degli Elfi', data: 'Sabato, 12 Dicembre 2026', luogo: 'Cascina Campazzo (MI)', sport: 'Corsa su strada',
    percorsi: ['10 km Corsa non competitiva  10.00 KM ', 'Camminata  5.00 KM '] })}
${riquadro({ codice: '15-salo-run-for-telethon-2027', nome: '15^ Salò run for Telethon', data: 'Domenica, 18 Aprile 2027', luogo: 'Trento', sport: 'Corsa su strada', stato: 'Le iscrizioni apriranno a breve' })}
${riquadro({ codice: 'vat-valmasti-xmas-trail-2026', nome: 'VAT ValmAsti XMas Trail', data: 'Domenica, 13 Dicembre 2026', luogo: 'Valmanera fraz. di Asti (AT)', sport: 'Trail Running', percorsi: ['ValmAsti XMas Trail  12.00 KM, 300m D+/D- '] })}
${riquadro({ codice: 'garmisch-trail-2027', nome: 'Garmisch Trail', data: 'Domenica, 18 Aprile 2027', luogo: 'Garmisch (DE)', sport: 'Trail Running', percorsi: ['Lugano Trail  20.00 KM, 900m D+/D- '] })}
${riquadro({ codice: 'cronoscalata-monte-san-giorgio-2027', nome: 'Cronoscalata Monte San Giorgio', data: 'Mercoledì, 05 Maggio 2027', luogo: 'Piossasco (TO)', sport: 'Trail Running',
    circuiti: ['Crazy Vertical Sunsets'], percorsi: ['Cronoscalata Monte San Giorgio  1.80 KM, 480m D+ '] })}
${riquadro({ codice: 'monte-misma-xmas-trail-2026', nome: 'Monte Misma Xmas Trail', data: 'Domenica, 06 Dicembre 2026', luogo: 'Villa Di Serio (BG)', sport: 'Trail Running', percorsi: ['Misma  25.00 KM, 1300m D+/D- '] })}
${riquadro({ codice: 'utlac-2027', nome: 'UTLAC', data: 'dal 05 al 09 Maggio 2027', luogo: 'Lecco', sport: 'SkyRunning', percorsi: ['UTLAC 250  259.00 KM, 12430m D+/D- ', 'Pacer UTLAC 250 '] })}
`;

// Scheda ridotta: dati schema.org e sezione «Download» (la sezione «Informazioni» con i recapiti non serve al lettore).
const scheda = ({ org = 'ASD Sportification', url = 'https://www.traildelpescatore.com', paese = 'IT', stato = 'EventScheduled', file = true } = {}) => `
<script type="application/ld+json">{ "@context":"https://schema.org", "@type":"Organization", "name":"Wedosport" }</script>
<script type="application/ld+json">
  { "@context": "https://schema.org", "@type": "SportsEvent", "name": "11° Trail del Pescatore",
    "startDate": "2026-12-20T10:00:00+01:00", "eventStatus": "https://schema.org/${stato}",
    "organizer": { "@type": "Organization", "name": "${org}", "url": "${url}" },
    "location": { "@type": "Place", "name": "Fossano (CN)", "address": { "@type": "PostalAddress", "addressLocality": "Fossano", "addressRegion": "CN", "addressCountry": "${paese}" } },
    "offers": [ { "@type": "Offer", "name": "TDP CLASSIC TRAIL", "price": "35.00" } , ] }
</script>
${file ? `<h2 data-nome="download">Download</h2><ul class="file-list">
  <li class="file-item"><div class="file-info"><span class="file-name"><i class="fas fa-file"></i>Regolamento</span></div>
  <a href="/documenti/58212_regolamento.pdf" download target="_blank" class="file-download">Clicca qui per scaricare</a></li>
  <li class="file-item"><div class="file-info"><span class="file-name"><i class="fas fa-file"></i>Mappa percorso</span></div>
  <a href="/documenti/58212_mappa.pdf" class="file-download">Clicca qui per scaricare</a></li></ul>` : ''}
<h2 data-nome="servizi">Servizi</h2><a href="/documenti/altro.pdf">non è un allegato della gara</a>`;

test('date su un giorno e su più giorni', () => {
  assert.deepEqual(date('Domenica, 20 Dicembre 2026'), { inizio: '2026-12-20', fine: null });
  assert.deepEqual(date('dal 06 al 07 Febbraio 2027'), { inizio: '2027-02-06', fine: '2027-02-07' });
  assert.deepEqual(date('dal 30 Aprile al 02 Maggio 2027'), { inizio: '2027-04-30', fine: '2027-05-02' });
  assert.deepEqual(date('dal 31 Dicembre al 01 Gennaio 2027'), { inizio: '2026-12-31', fine: '2027-01-01' });
  assert.equal(date('data da definire'), null);
});

test('luoghi', () => {
  assert.deepEqual(luogo('Fossano (CN)'), { comune: 'Fossano', localita: null, provincia: 'CN', nazione: 'IT' });
  assert.deepEqual(luogo('Valmanera fraz. di Asti (AT)'), { comune: 'Asti', localita: 'Valmanera', provincia: 'AT', nazione: 'IT' });
  assert.deepEqual(luogo('Trento'), { comune: 'Trento', localita: null, provincia: 'TN', nazione: 'IT' });
  assert.deepEqual(luogo('Ronco Scrivia'), { comune: 'Ronco Scrivia', localita: null, provincia: null, nazione: 'IT' });
  assert.deepEqual(luogo('Garmisch (DE)'), { comune: 'Garmisch', localita: null, provincia: null, nazione: 'DE' });
  assert.equal(luogo('Atlantide (QQ)').nazione, 'ZZ'); // sigla sconosciuta: estero, paese da scegliere in /admin/
  // «(CH)» è anche Chieti: dalla sola pagina non si distingue, la nazione della scheda decide (applicaNazione)
  assert.equal(luogo('Lugano (CH)').provincia, 'CH');
});

test('percorsi, nomi e discipline', () => {
  assert.deepEqual(percorso('&#9679 TDP CLASSIC TRAIL  21.00 KM, 350m D+/D- '), { nome: 'TDP CLASSIC TRAIL', km: 21, dislivello: 350 });
  assert.deepEqual(percorso('Magnifica Salodium Long Trail  31.30 KM, 1523m D+/D-'), { nome: 'Magnifica Salodium Long Trail', km: 31.3, dislivello: 1523 });
  assert.deepEqual(percorso('48h UP and DOWN'), { nome: '48h UP and DOWN', km: null, dislivello: null });
  assert.equal(nomePulito('11° Trail del Pescatore'), 'Trail del Pescatore');
  assert.equal(nomePulito('15^ Salò run for Telethon'), 'Salò run for Telethon');
  assert.equal(nomePulito('Elba Trail Edizione XVII'), 'Elba Trail');
  assert.equal(disciplina('Trail Running', 'Snow Vertical Chamois', [{ km: 4 }]), 'vertical');
  assert.equal(disciplina('Trail Running', 'Trail delle Miniere', [{ km: 30 }, { km: 8 }]), 'trail');
  assert.equal(disciplina('Trail Running', 'Vertical e Trail', [{ km: 4 }, { km: 21 }]), 'trail');
  assert.equal(disciplina('Trail Running', 'Monte Misma Xmas Sky Trail', [{ km: 25 }]), 'sky');
  assert.equal(disciplina('SkyRunning', 'Elba Trail', [{ km: 58 }]), 'sky');
  assert.equal(disciplina('Corsa in montagna', 'Proai Gölem', [{ km: 29 }]), 'trail');
  assert.equal(disciplina('Sci Alpinismo', 'Skialp', []), null);
});

test('pagina «Iscrizioni aperte» → gare (scarti, percorsi, luoghi)', () => {
  const righe = leggiPagina(PAGINA);
  assert.equal(righe.length, 10);
  assert.ok(righe.every((r) => r.percorsi.every((p) => !/elenco iscritti/i.test(p.nome))));
  const motivi = Object.fromEntries(righe.map((r) => [r.codice, motivoScarto(r, '2026-12-07')]));
  assert.deepEqual(motivi, {
    '11-trail-del-pescatore-2026': null,
    'trail-delle-miniere-2027': null,
    'skialp-pink-circuit-chamois-2027': 'sport: Sci Alpinismo',
    'corsa-degli-elfi-2026': 'non competitiva',
    '15-salo-run-for-telethon-2027': null,
    'vat-valmasti-xmas-trail-2026': null,
    'garmisch-trail-2027': null, // all'estero: tenuta, con nazione DE (7/12/2026)
    'cronoscalata-monte-san-giorgio-2027': null,
    'monte-misma-xmas-trail-2026': 'conclusa',
    'utlac-2027': null,
  });
  const gare = righe.filter((r) => !motivoScarto(r, '2026-12-07')).map(inGara);
  for (const g of gare) assert.deepEqual(verificaGara(g, { fonte: 'WEDOSPORT' }), [], g.codice);
  const g = (codice) => gare.find((x) => x.codice === codice);

  const pescatore = g('11-trail-del-pescatore-2026');
  assert.equal(pescatore.nome, 'Trail del Pescatore');
  assert.equal(pescatore.link, 'https://www.wedosport.net/11-trail-del-pescatore-2026');
  assert.equal(pescatore.iscrizioni_link, 'https://www.wedosport.net/11-trail-del-pescatore-2026/iscrizioni');
  assert.equal(pescatore.iscrizioni_piattaforma, 'WeDoSport');
  assert.equal(pescatore.regione, 'Piemonte');
  assert.deepEqual(pescatore.percorsi, [{ km: 21, dislivello: 350, nome: 'TDP CLASSIC TRAIL' }]); // tolti non competitiva e dog trail

  const miniere = g('trail-delle-miniere-2027');
  assert.equal(miniere.data_fine, '2027-02-07');
  assert.equal(miniere.provincia, 'SU');
  assert.equal(miniere.circuito, 'ITRA National League Italy · UISP BRESCIA TRAIL SERIES');
  assert.deepEqual(miniere.percorsi.map((p) => p.km), [30, 12]); // «Singolo» e «Coppia» uguali: uno solo

  const salo = g('15-salo-run-for-telethon-2027');
  assert.equal(salo.nome, 'Salò run for Telethon');
  assert.equal(salo.provincia, 'TN');
  assert.equal(salo.disciplina, 'strada');
  assert.deepEqual(salo.percorsi, []);
  assert.doesNotMatch(salo.dati, /distanze/);

  assert.equal(g('vat-valmasti-xmas-trail-2026').localita, 'Valmanera');
  assert.equal(g('cronoscalata-monte-san-giorgio-2027').disciplina, 'vertical'); // circuito «Crazy Vertical Sunsets», 1,8 km
  const utlac = g('utlac-2027');
  assert.equal(utlac.nome, 'UTLAC'); // la sigla resta com'è
  assert.equal(utlac.disciplina, 'sky');
  const garmisch = g('garmisch-trail-2027');
  assert.equal(garmisch.nazione, 'DE');
  assert.equal(garmisch.provincia, null);
  assert.equal(garmisch.regione, null);
  assert.equal(pescatore.nazione, 'IT');
  assert.deepEqual(utlac.percorsi.map((p) => p.nome), ['UTLAC 250']); // il pacer non è un percorso
});

test('scheda: organizzatore, sito, regolamento, estero e annullata', () => {
  assert.deepEqual(leggiScheda(scheda()), {
    nazione: 'IT',
    annullata: false,
    organizzatore: 'ASD Sportification',
    organizzatore_scartato: false,
    sito_ufficiale: 'https://www.traildelpescatore.com/',
    allegati: [
      { tipo: 'Regolamento', link: 'https://www.wedosport.net/documenti/58212_regolamento.pdf' },
      { tipo: 'Percorso', link: 'https://www.wedosport.net/documenti/58212_mappa.pdf' },
    ],
  });
  assert.equal(leggiScheda(scheda({ paese: 'CH' })).nazione, 'CH');
  assert.equal(leggiScheda(scheda({ paese: 'Italia' })).nazione, 'IT'); // nome per esteso → sigla
  // la scheda corregge l'elenco: «Lugano (CH)» letto come Chieti diventa Svizzera, senza provincia né regione
  const lugano = applicaNazione({ nazione: 'IT', provincia: 'CH', regione: 'Abruzzo' }, 'CH');
  assert.deepEqual(lugano, { nazione: 'CH', provincia: null, regione: null });
  assert.deepEqual(verificaGara({ fonte: 'WEDOSPORT', codice: 'x', nome: 'x', data: '2027-01-01', dati: 'd', ...lugano }), []);
  assert.deepEqual(applicaNazione({ nazione: 'IT', provincia: 'CH', regione: 'Abruzzo' }, 'IT').provincia, 'CH');
  assert.deepEqual(applicaNazione({ nazione: 'IT', provincia: 'CH', regione: 'Abruzzo' }, null).provincia, 'CH');
  assert.equal(leggiScheda(scheda({ stato: 'EventCancelled' })).annullata, true);
  // nome di persona: non si prende
  const persona = leggiScheda(scheda({ org: 'Mario Bianchi', file: false }));
  assert.equal(persona.organizzatore, null);
  assert.equal(persona.organizzatore_scartato, true);
  assert.deepEqual(persona.allegati, []);
  // il sito dell'organizzatore che è una pagina d'iscrizione o Wedosport stessa non è il sito della gara
  assert.equal(leggiScheda(scheda({ url: 'https://www.wedosport.net/11-trail-del-pescatore-2026' })).sito_ufficiale, null);
  assert.equal(leggiScheda(scheda({ url: 'https://www.endu.net/it/events/pescatore' })).sito_ufficiale, null);
  assert.equal(leggiScheda('<html>pagina senza dati</html>'), null);
  assert.ok(eSocieta('A.S.D. Brutal Project') && eSocieta('Polisportiva Villese ASD') && eSocieta('Pro Loco Chamois'));
  assert.ok(eSocieta('Larius ssdrls') && eSocieta('A.S.C.D. Silvano Fedi') && eSocieta('SISPORT S.S.D. a R.L.'));
  assert.ok(!eSocieta('Mario Bianchi'));
});
