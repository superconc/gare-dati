# gare-dati

Lettori automatici (parser) del **calendario gare di corsa** di [samuelecomparetti.it](https://samuelecomparetti.it).

Leggono le fonti pubbliche (calendario FIDAL, calendario FISky, gare con iscrizioni su Wedosport) e aggiornano il database del sito,
in due ambienti con lo stesso codice: **test** (tabelle `dev_` del progetto Supabase del sito, anteprima su Cloudflare) e
**produzione** (tabelle `prod_`, sito vero su SiteGround). Il test gira ogni lunedì; la produzione per ora solo a mano.

Il progetto completo (decisioni, fonti, regole) è nel repository del sito, file `docs/calendario-gare.md`.

## Come funziona

Un solo flusso per tutte le fonti. Ogni lettore dice **solo** cosa leggere e come trasformare una pagina in gare;
tutto il resto lo fa il motore comune, uguale per tutti.

- `lib/lettore.mjs`: l'«interfaccia». Ogni `lettori/<nome>.mjs` esporta `definisciLettore({ nome, fonte, fonteNome,
  descrizione, pagine, leggi, unisci?, completa?, opzioni? })`. Un lettore incompleto o con proprietà sbagliate viene rifiutato.
- `lib/motore.mjs`: il flusso. Pagine → lettura (download con pausa e tentativi) → unione dei doppioni →
  completamento facoltativo → **controllo del contratto** → esito (ok, parziale, errore) → database o file → rapporto.
  Ogni problema ha la stessa forma: fase, messaggio, indirizzo o codice, data e ora.
- Stato del lettore (dal 7/12/2026): `ctx.stato` è un oggetto che il lettore ritrova al giro dopo (per esempio le schede
  FIDAL già lette). Descrive ciò che il database ha già ricevuto, quindi ce n'è **uno per ambiente**:
  `rapporti/dev/<nome>-stato.json` e `rapporti/prod/<nome>-stato.json`. Il motore lo salva **solo** dopo un invio
  riuscito a quel database (mai con `--solo-lettura`). Solo dati tecnici: codici e date.
- Due ambienti (dall'8/12/2026): `--ambiente dev` (test, predefinito) o `--ambiente prod` (produzione); `lib/database.mjs`
  sceglie funzione, utente e password. Ogni lettura finisce in `rapporti/<nome>-gare.json` (escluso dal repository).
  Le fonti si leggono **una volta sola**: il test legge anche per la produzione (`--condividi prod`) e la produzione
  invia le stesse gare (`--riusa-lettura`). Il riuso vale solo se la lettura ha meno di 24 ore ed è partita dallo stesso
  stato della produzione o da zero (altrimenti le gare saltate arriverebbero senza i dati della scheda); se gli stati
  sono diversi il test legge tutto (circa un'ora, poi gli stati tornano uguali); se il riuso non è sicuro la produzione
  legge da sola.
- `lib/contratto.mjs`: forma di una gara (campi ammessi, date, discipline, indirizzi, percorsi, paese). Le gare non valide
  sono scartate e segnalate: al database arrivano solo gare valide.
- Paese (dal 7/12/2026): campo `nazione` con la sigla a due lettere (`IT` se manca; `ZZ` = estero senza paese, da
  scegliere nell'admin). All'estero provincia e regione restano vuote. Nomi e sigle dei paesi in `lib/territorio.mjs`
  (`PAESI`, `siglaPaese`, `codicePaese`), stesso elenco di `src/lib/catalogo.ts` del sito.
- `lib/registro.mjs`: trova da solo i lettori nella cartella `lettori/` (niente elenchi da aggiornare).
- `giro.mjs`: il comando. `tutti` esegue i lettori attivi uno dopo l'altro (se uno fallisce gli altri partono lo stesso).
- Lettori:
  - `fidal`: calendario `fidal.it` nazionale e regionale (12 mesi, 2 pagine al mese: nazionale e una sola pagina
    regionale con tutte le regioni; la regione si ricava dalla provincia). Tiene strada, ultramaratona, montagna,
    trail e cross, scarta pista, indoor, outdoor, marcia e nordic walking; distanze anche dal nome. Completamento
    (`lettori/parti/fidal-schede.mjs`): scheda della gara per distanze, organizzatore, sito o pagina d'iscrizione e
    allegati PDF, mai email, telefoni e nomi dei responsabili. Dal 7/12/2026 non tutte le schede ogni settimana: gare
    nuove o con la data cambiata subito, gare dei prossimi 45 giorni ogni settimana, le altre a turno (un quarto per
    settimana, ognuna ogni 4 settimane; comunque se l'ultima lettura ha più di 35 giorni). Elenco delle schede lette in
    `rapporti/dev/fidal-stato.json` e `rapporti/prod/fidal-stato.json`; `--schede tutte` le rilegge tutte. Circa 380 pagine a settimana (prima 1.180).
    Località «Belgrado --» = estero senza paese (`ZZ`; «Sdd --» e «Sedi Varie --» no), «RSM» = San Marino.
  - `fisky`: calendario `skyrunningitalia.it` dell'anno in corso e del successivo (pagina facoltativa), solo gare non
    concluse; disciplina «vertical» se ha solo percorsi vertical, altrimenti «sky». Paesi scritti per esteso
    («Azpeitia - Spagna», «CROAZIA») → `nazione`.
  - `wedosport`: pagina «Iscrizioni aperte» di `wedosport.net` (circa 90 eventi, soprattutto trail) e scheda di ogni
    gara di corsa. Tiene trail, sky, strada e corsa in montagna, scarta sci alpinismo e altri sport, percorsi non
    competitivi, camminate, dog trail e pacer; gare all'estero tenute (paese dalla scheda, più sicuro della sigla
    dell'elenco: «(CH)» è Chieti o la Svizzera). Dalla
    scheda solo i dati schema.org (organizzatore se è una società, sito ufficiale, nazione) e la sezione Download
    (regolamento), mai i recapiti.
- Nel database la funzione `dev_lettori_importa` (test) o `prod_lettori_importa` (produzione, stessa funzione) decide
  gara nuova (bozza), aggiornamento o proposta da approvare.
  Le gare approvate o modificate a mano dall'admin non si toccano più: passano solo l'annullamento e il cambio di data
  letti dalla fonte, come proposta se la gara è online (dall'8/12/2026, script 018, 019 e 020 del sito).
- `.github/workflows/giro-settimanale.yml`: il lunedì notte esegue il giro del **test**; a mano da **Actions** si sceglie
  «test», «test e produzione» (una lettura, due invii) o «produzione». Passo «test» nell'environment GitHub `test`,
  passo «produzione» nell'environment `produzione`, ciascuno con la sua password. La programmazione della produzione è
  da decidere.
- `rapporti/dev/` e `rapporti/prod/`: breve rapporto dell'ultimo giro di ogni lettore in quell'ambiente (serve anche a
  tenere attive le esecuzioni programmate) e stato dei lettori che lo usano (`<nome>-stato.json`); il workflow li salva
  nel repository.

Buone maniere: nome riconoscibile (`gare-dati/0.1`), una richiesta ogni 3 secondi, una lettura a settimana.

## Comandi

```bash
npm ci
npm test
node giro.mjs elenco                                              # lettori e loro opzioni
node giro.mjs tutti --solo-lettura --senza-completamento          # prova veloce di tutti, non scrive nel database
node giro.mjs fidal --solo-lettura --mesi 1 --regioni LOMBARDIA   # un lettore con le sue opzioni
node giro.mjs fidal --schede tutte                                # FIDAL rileggendo tutte le schede
node giro.mjs fidal --da rapporti/fidal-gare.json --solo-lettura  # riparte dalle gare già lette (solo completamento)
node giro.mjs tutti                                               # giro vero nel test (serve LETTORE_DEV_PASSWORD)
node giro.mjs tutti --ambiente prod                               # giro vero in produzione (serve LETTORE_PROD_PASSWORD)
node giro.mjs tutti --ambiente dev --condividi prod               # test e produzione con una sola lettura delle fonti:
node giro.mjs tutti --ambiente prod --riusa-lettura               #   prima il test, poi la produzione riusa la lettura
```

## Nuova fonte

1. Copiare `lettori/_modello.mjs` in `lettori/<nome>.mjs` (nome = colonna `parser` di `dev_fonti`) e compilare le parti
   «DA FARE»: `pagine`, `leggi` e le funzioni che trasformano l'HTML in gare.
2. Test in `test/<nome>.test.mjs` con un estratto ridotto della pagina: è obbligatorio, `npm test` controlla che ci sia.
3. Prova: `node giro.mjs <nome> --solo-lettura`.
4. Nel database del sito, scheda tecnica della fonte in `dev_fonti` (sigla, parser, metodo, pagine, frequenza, dati
   forniti, destinazione, note tecniche).

Non serve toccare `giro.mjs`, il motore né il workflow.

## Accesso al database

Nel test il lettore entra come utente `lettore_dev`, in produzione come `lettore_prod`: ognuno può **solo** eseguire la
funzione di importazione del suo ambiente, non legge né modifica direttamente le tabelle e non può scrivere
nell'altro ambiente. Le password stanno solo nei GitHub Secrets, mai nel codice: environment `test`, secret
`LETTORE_DEV_PASSWORD`; environment `produzione`, secret `LETTORE_PROD_PASSWORD`.
