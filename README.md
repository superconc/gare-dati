# gare-dati

Lettori automatici (parser) del **calendario gare di corsa** di [samuelecomparetti.it](https://samuelecomparetti.it).

Leggono le fonti pubbliche (calendario FIDAL e calendario FISky) e aggiornano il database del sito. **Per ora lavorano solo
sui dati di test** (tabelle `dev_` del progetto Supabase del sito): il catalogo si vede solo nell'anteprima.

Il progetto completo (decisioni, fonti, regole) è nel repository del sito, file `docs/calendario-gare.md`.

## Come funziona

- `lettori/fidal.mjs`: legge `fidal.it/calendario.php` (calendario nazionale e di tutte le regioni, 12 mesi avanti),
  tiene strada, ultramaratona, montagna, trail e cross, scarta pista, indoor, outdoor, marcia e nordic walking.
  Se la riga non ha distanze, le ricava dal nome («Km 9,900», «15/22/45 KM», «Mezza Maratona»).
- `lettori/fidal-schede.mjs`: apre poi la scheda di ogni gara non passata e prende distanze, organizzatore, sito
  (o pagina d'iscrizione, se è una piattaforma come Endu) e allegati PDF. Non salva email, telefoni e nomi dei responsabili.
- `lettori/fisky.mjs`: legge `skyrunningitalia.it/pages/Calendario-gare-<anno>` (anno in corso e successivo, solo gare
  non concluse); una riga per percorso con specialità, km, dislivello e link al sito della gara; righe con stessa data e
  stesso link = una gara; disciplina «vertical» se ha solo percorsi vertical, altrimenti «sky».
- `giro.mjs`: esegue un lettore e invia le gare al database con la funzione `dev_lettori_importa`.
  Le gare nuove entrano in bozza; data cambiata e annullamento di gare già pubblicabili diventano proposte da
  approvare nell'area amministratore del sito; i dati già presenti non vengono sovrascritti.
- `.github/workflows/giro-settimanale.yml`: giro automatico il lunedì notte; si lancia anche a mano da **Actions**.
- `rapporti/`: breve rapporto dell'ultimo giro (serve anche a tenere attive le esecuzioni programmate).

Buone maniere: nome riconoscibile (`gare-dati/0.1`), una richiesta ogni 3 secondi, una lettura a settimana.

## Comandi

```bash
npm ci
npm test
node giro.mjs fidal --solo-lettura --mesi 1 --regioni LOMBARDIA   # prova veloce, non scrive nel database
node giro.mjs fidal                                              # giro completo con le schede, circa 1h20 (serve LETTORE_DEV_PASSWORD)
node giro.mjs fidal --da rapporti/fidal-gare.json --solo-lettura  # solo le schede, partendo dalle gare già lette
node giro.mjs fisky --solo-lettura                               # FISky: 2 pagine, pochi secondi
```

## Nuova fonte

1. `lettori/<parser>.mjs` che esporta `FONTE` (sigla), `FONTE_NOME` (uguale al nome in `dev_fonti`) e una funzione che
   restituisce `{ gare, rapporto }`; test in `test/<parser>.test.mjs`.
2. Una voce nella mappa `LETTORI` di `giro.mjs` e un passo nel workflow.
3. Nel database del sito, scheda tecnica della fonte in `dev_fonti` (sigla, parser, metodo, pagine, frequenza, dati
   forniti, destinazione, note tecniche): vedi `supabase/sql/007_catalogo_fonti_e_lettori_dev.sql` del sito.

## Accesso al database

Il lettore entra come utente `lettore_dev`, che può **solo** eseguire la funzione di importazione: non legge né
modifica direttamente le tabelle e non ha accesso ai dati di produzione. La password sta solo nei GitHub Secrets
(environment `test`, secret `LETTORE_DEV_PASSWORD`), mai nel codice.
