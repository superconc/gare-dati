# gare-dati

Lettori automatici (parser) del **calendario gare di corsa** di [samuelecomparetti.it](https://samuelecomparetti.it).

Leggono le fonti pubbliche (calendario FIDAL, calendario FISky, gare con iscrizioni su Wedosport) e aggiornano il database del sito. **Per ora lavorano solo
sui dati di test** (tabelle `dev_` del progetto Supabase del sito): il catalogo si vede solo nell'anteprima.

Il progetto completo (decisioni, fonti, regole) è nel repository del sito, file `docs/calendario-gare.md`.

## Come funziona

Un solo flusso per tutte le fonti. Ogni lettore dice **solo** cosa leggere e come trasformare una pagina in gare;
tutto il resto lo fa il motore comune, uguale per tutti.

- `lib/lettore.mjs`: l'«interfaccia». Ogni `lettori/<nome>.mjs` esporta `definisciLettore({ nome, fonte, fonteNome,
  descrizione, pagine, leggi, unisci?, completa?, opzioni? })`. Un lettore incompleto o con proprietà sbagliate viene rifiutato.
- `lib/motore.mjs`: il flusso. Pagine → lettura (download con pausa e tentativi) → unione dei doppioni →
  completamento facoltativo → **controllo del contratto** → esito (ok, parziale, errore) → database o file → rapporto.
  Ogni problema ha la stessa forma: fase, messaggio, indirizzo o codice, data e ora.
- `lib/contratto.mjs`: forma di una gara (campi ammessi, date, discipline, indirizzi, percorsi, paese). Le gare non valide
  sono scartate e segnalate: al database arrivano solo gare valide.
- Paese (dal 7/12/2026): campo `nazione` con la sigla a due lettere (`IT` se manca; `ZZ` = estero senza paese, da
  scegliere nell'admin). All'estero provincia e regione restano vuote. Nomi e sigle dei paesi in `lib/territorio.mjs`
  (`PAESI`, `siglaPaese`, `codicePaese`), stesso elenco di `src/lib/catalogo.ts` del sito.
- `lib/registro.mjs`: trova da solo i lettori nella cartella `lettori/` (niente elenchi da aggiornare).
- `giro.mjs`: il comando. `tutti` esegue i lettori attivi uno dopo l'altro (se uno fallisce gli altri partono lo stesso).
- Lettori:
  - `fidal`: calendario `fidal.it` nazionale e di tutte le regioni (12 mesi). Tiene strada, ultramaratona, montagna,
    trail e cross, scarta pista, indoor, outdoor, marcia e nordic walking; distanze anche dal nome. Completamento
    (`lettori/parti/fidal-schede.mjs`): scheda di ogni gara futura per distanze, organizzatore, sito o pagina
    d'iscrizione e allegati PDF, mai email, telefoni e nomi dei responsabili. Località «Belgrado --» = estero senza
    paese (`ZZ`; «Sdd --» e «Sedi Varie --» no), «RSM» = San Marino.
  - `fisky`: calendario `skyrunningitalia.it` dell'anno in corso e del successivo (pagina facoltativa), solo gare non
    concluse; disciplina «vertical» se ha solo percorsi vertical, altrimenti «sky». Paesi scritti per esteso
    («Azpeitia - Spagna», «CROAZIA») → `nazione`.
  - `wedosport`: pagina «Iscrizioni aperte» di `wedosport.net` (circa 90 eventi, soprattutto trail) e scheda di ogni
    gara di corsa. Tiene trail, sky, strada e corsa in montagna, scarta sci alpinismo e altri sport, percorsi non
    competitivi, camminate, dog trail e pacer; gare all'estero tenute (paese dalla scheda, più sicuro della sigla
    dell'elenco: «(CH)» è Chieti o la Svizzera). Dalla
    scheda solo i dati schema.org (organizzatore se è una società, sito ufficiale, nazione) e la sezione Download
    (regolamento), mai i recapiti.
- Nel database la funzione `dev_lettori_importa` decide gara nuova (bozza), aggiornamento o proposta da approvare.
- `.github/workflows/giro-settimanale.yml`: il lunedì notte esegue `node giro.mjs tutti`; si lancia anche a mano da **Actions**.
- `rapporti/`: breve rapporto dell'ultimo giro di ogni lettore (serve anche a tenere attive le esecuzioni programmate).

Buone maniere: nome riconoscibile (`gare-dati/0.1`), una richiesta ogni 3 secondi, una lettura a settimana.

## Comandi

```bash
npm ci
npm test
node giro.mjs elenco                                              # lettori e loro opzioni
node giro.mjs tutti --solo-lettura --senza-completamento          # prova veloce di tutti, non scrive nel database
node giro.mjs fidal --solo-lettura --mesi 1 --regioni LOMBARDIA   # un lettore con le sue opzioni
node giro.mjs fidal --da rapporti/fidal-gare.json --solo-lettura  # riparte dalle gare già lette (solo completamento)
node giro.mjs tutti                                               # giro vero (serve LETTORE_DEV_PASSWORD)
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

Il lettore entra come utente `lettore_dev`, che può **solo** eseguire la funzione di importazione: non legge né
modifica direttamente le tabelle e non ha accesso ai dati di produzione. La password sta solo nei GitHub Secrets
(environment `test`, secret `LETTORE_DEV_PASSWORD`), mai nel codice.
