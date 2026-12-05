# gare-dati

Lettori automatici (parser) del **calendario gare di corsa** di [samuelecomparetti.it](https://samuelecomparetti.it).

Leggono le fonti pubbliche (per ora il calendario FIDAL) e aggiornano il database del sito. **Per ora lavorano solo
sui dati di test** (tabelle `dev_` del progetto Supabase del sito): il catalogo si vede solo nell'anteprima.

Il progetto completo (decisioni, fonti, regole) è nel repository del sito, file `docs/calendario-gare.md`.

## Come funziona

- `lettori/fidal.mjs`: legge `fidal.it/calendario.php` (calendario nazionale e di tutte le regioni, 12 mesi avanti),
  tiene strada, ultramaratona, montagna, trail e cross, scarta pista, indoor, outdoor, marcia e nordic walking.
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
node giro.mjs fidal                                              # giro completo (serve LETTORE_DEV_PASSWORD)
```

## Accesso al database

Il lettore entra come utente `lettore_dev`, che può **solo** eseguire la funzione di importazione: non legge né
modifica direttamente le tabelle e non ha accesso ai dati di produzione. La password sta solo nei GitHub Secrets
(environment `test`, secret `LETTORE_DEV_PASSWORD`), mai nel codice.
